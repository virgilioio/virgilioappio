import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeadersFor, handlePreflight } from "../_shared/cors.ts";

const PDL_API_KEY = Deno.env.get('PDL_API_KEY');
const PDL_SEARCH_URL = 'https://api.peopledatalabs.com/v5/person/search';

// Hard cap: NEVER return more than 10 PDL results per search
const ABSOLUTE_MAX_LIMIT = 10;

interface SearchCriteria {
  title_keywords?: string[];
  locations?: string[];
  skills?: string[];
  company_names?: string[];
  user_company_names?: string[];
  researched_companies?: string[];
  seniorities?: string[];
  keywords?: string[];
}

// ── Query builders ──────────────────────────────────────────────

function titleClause(titles: string[]): Record<string, any> {
  return {
    bool: {
      should: titles.map(t => ({ term: { job_title: t } }))
    }
  };
}

function locationClauses(locations: string[]): Record<string, any> | null {
  const clauses: any[] = [];
  for (const loc of locations) {
    const parts = loc.split(',').map((p: string) => p.trim());
    if (parts.length === 3) {
      clauses.push({ bool: { must: [
        { term: { location_locality: parts[0] } },
        { term: { location_country: parts[2].toLowerCase() } }
      ]}});
    } else if (parts.length === 2) {
      clauses.push({ bool: { must: [
        { term: { location_region: parts[0] } },
        { term: { location_country: parts[1].toLowerCase() } }
      ]}});
    } else if (parts.length === 1) {
      clauses.push({ term: { location_country: parts[0].toLowerCase() } });
    }
  }
  return clauses.length ? { bool: { should: clauses } } : null;
}

function skillsClauses(skills: string[]): Record<string, any> {
  return {
    bool: {
      should: skills.map(s => ({ term: { skills: s } }))
    }
  };
}

function companyClauses(criteria: SearchCriteria): Record<string, any> | null {
  const all = [
    ...(criteria.user_company_names || []),
    ...(criteria.researched_companies || []),
    ...(criteria.company_names || [])
  ].filter(Boolean);
  if (!all.length) return null;
  return {
    bool: {
      should: all.map(c => ({ term: { job_company_name: c } }))
    }
  };
}

/**
 * Build progressive query attempts — return array of queries to try in order.
 * First non-empty result wins.
 */
function buildQueryAttempts(criteria: SearchCriteria): Array<{ label: string; query: Record<string, any> }> {
  const titles = criteria.title_keywords || [];
  if (!titles.length) return [];

  const attempts: Array<{ label: string; query: Record<string, any> }> = [];
  const tc = titleClause(titles);
  const lc = criteria.locations?.length ? locationClauses(criteria.locations!) : null;
  const sc = criteria.skills?.length ? skillsClauses(criteria.skills!) : null;
  const cc = companyClauses(criteria);

  // Attempt 1: titles + location (if location provided)
  if (lc) {
    attempts.push({
      label: 'titles+location',
      query: { query: { bool: { must: [tc, lc] } } }
    });
  }

  // Attempt 2: titles only (broadest)
  attempts.push({
    label: 'titles_only',
    query: { query: { bool: { must: [tc] } } }
  });

  // Attempt 3: titles + companies (if provided)
  if (cc) {
    attempts.push({
      label: 'titles+companies',
      query: { query: { bool: { must: [tc], should: [cc] } } }
    });
  }

  // Attempt 4: titles + skills (if provided)
  if (sc) {
    attempts.push({
      label: 'titles+skills',
      query: { query: { bool: { must: [tc], should: [sc] } } }
    });
  }

  return attempts;
}

// PDL hides fields the plan doesn't unlock as `true` instead of a value (emails,
// phone_numbers, location_names...). Read lists and text only when they are one,
// so a hidden field never stops the whole search (2026-12-02).
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const joined = (v: unknown): string | null => {
  const parts = arr(v).filter((x) => typeof x === 'string' && x.trim());
  return parts.length ? parts.join(', ') : null;
};

/**
 * Map a PDL person result to our MatchedCandidate shape with ALL fields
 */
function mapPdlCandidate(person: any): any {
  const experience = arr(person.experience).filter((exp: any) => exp && typeof exp === 'object').map((exp: any) => ({
    company: str(exp.company?.name),
    title: str(exp.title?.name),
    start_date: exp.start_date || null,
    end_date: exp.end_date || null,
    is_current: exp.is_primary === true,
    location: joined(exp.location_names),
    summary: str(exp.summary),
    company_size: exp.company?.size || null,
    company_industry: exp.company?.industry || null,
  }));

  const education = arr(person.education).filter((edu: any) => edu && typeof edu === 'object').map((edu: any) => ({
    school: str(edu.school?.name),
    degree: joined(edu.degrees),
    field_of_study: joined(edu.majors),
    start_date: edu.start_date || null,
    end_date: edu.end_date || null,
  }));

  const certifications = arr(person.certifications)
    .map((cert: any) => ({
      name: typeof cert === 'string' ? str(cert) : str(cert?.name),
      organization: cert && typeof cert === 'object' ? str(cert.organization) : null,
    }))
    .filter((c) => c.name);

  const emails = arr(person.emails)
    .map((e: any) => ({
      address: typeof e === 'string' ? str(e) : str(e?.address),
      type: e && typeof e === 'object' ? str(e.type) : null,
    }))
    .filter((e) => e.address);

  const phones = [...arr(person.phone_numbers), person.mobile_phone]
    .map((p: any) => ({
      number: typeof p === 'string' ? str(p) : str(p?.number),
      type: p && typeof p === 'object' ? str(p.type) : null,
    }))
    .filter((p) => p.number);

  const currentExp = experience.find((e: any) => e.is_current) || experience[0];
  const name = str(person.full_name) || [str(person.first_name), str(person.last_name)].filter(Boolean).join(' ');

  return {
    pdl_id: person.id,
    full_name: name,
    candidate_name: name,
    headline: str(person.headline) || currentExp?.title || null,
    current_title: str(person.job_title) || currentExp?.title || null,
    current_company: str(person.job_company_name) || currentExp?.company || null,
    linkedin_url: str(person.linkedin_url),
    github_url: str(person.github_url),
    twitter_url: str(person.twitter_url),
    website_url: str(person.website_url) || str(arr(person.personal_urls)[0]),
    location_city: str(person.location_locality),
    location_state: str(person.location_region),
    location_country: str(person.location_country),
    summary: str(person.summary) || str(person.bio),
    skills: arr(person.skills).filter((x: any) => typeof x === 'string'),
    job_title_levels: arr(person.job_title_levels).filter((x: any) => typeof x === 'string'),
    experience,
    education,
    certifications,
    emails,
    phones,
    has_email: emails.length > 0,
    has_phone: phones.length > 0,
    has_location: !!(str(person.location_locality) || str(person.location_region) || str(person.location_country)),
    source: 'pdl',
    is_preview: false,
    needs_enrichment: false,
    match_score: 100,
    match_tier: 'good',
  };
}

/**
 * Execute a single PDL search attempt
 */
async function executePdlSearch(
  pdlQuery: Record<string, any>,
  effectiveLimit: number
): Promise<{ people: any[]; totalAvailable: number; status: number }> {
  const response = await fetch(PDL_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': PDL_API_KEY!,
    },
    body: JSON.stringify({
      ...pdlQuery,
      size: effectiveLimit,
      dataset: 'all',
      titlecase: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.warn(`⚠️ PDL API ${response.status}: ${errorText}`);
    return { people: [], totalAvailable: 0, status: response.status };
  }

  const data = await response.json();
  return {
    people: arr(data?.data),
    totalAvailable: data.total || 0,
    status: response.status,
  };
}

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;

  const origin = req.headers.get('Origin') ?? req.headers.get('origin') ?? undefined;
  const cors = corsHeadersFor(origin);

  try {
    const { criteria, limit = 5 } = await req.json();
    const effectiveLimit = Math.min(Math.max(limit, 1), ABSOLUTE_MAX_LIMIT);

    console.log(`🔍 PDL Search: limit=${effectiveLimit}, criteria:`, JSON.stringify(criteria));

    if (!PDL_API_KEY) {
      throw new Error('PDL_API_KEY not configured');
    }

    if (!criteria?.title_keywords?.length) {
      return new Response(JSON.stringify({
        candidates: [],
        total_count: 0,
        provider: 'pdl',
        message: 'No title keywords provided for PDL search'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...cors },
      });
    }

    // Build progressive query attempts
    const attempts = buildQueryAttempts(criteria);

    let winningLabel = 'none';
    let winningPeople: any[] = [];
    let winningTotal = 0;

    for (const attempt of attempts) {
      console.log(`📡 PDL attempt [${attempt.label}]:`, JSON.stringify(attempt.query));

      const result = await executePdlSearch(attempt.query, effectiveLimit);

      if (result.people.length > 0) {
        winningLabel = attempt.label;
        winningPeople = result.people;
        winningTotal = result.totalAvailable;
        console.log(`✅ PDL [${attempt.label}] returned ${result.people.length} results (total: ${result.totalAvailable})`);
        break; // First non-empty wins — stop to avoid burning more credits
      }

      console.log(`⚠️ PDL [${attempt.label}] returned 0 results, trying next...`);
    }

    if (winningPeople.length === 0) {
      console.log('❌ PDL: all query attempts returned 0 results');
      return new Response(JSON.stringify({
        candidates: [],
        total_count: 0,
        provider: 'pdl',
        winning_strategy: 'none',
        message: 'No PDL results for any query strategy',
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...cors },
      });
    }

    const candidates = winningPeople.map(mapPdlCandidate);

    return new Response(JSON.stringify({
      candidates,
      total_count: winningTotal,
      provider: 'pdl',
      credits_used: winningPeople.length,
      winning_strategy: winningLabel,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...cors },
    });

  } catch (error: any) {
    console.error('❌ PDL search error:', error);
    return new Response(JSON.stringify({
      candidates: [],
      total_count: 0,
      provider: 'pdl',
      error: error.message,
    }), {
      status: 200, // Return 200 so orchestrator treats it as graceful fallback
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }
});
