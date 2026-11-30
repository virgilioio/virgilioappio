import { createClient } from 'npm:@supabase/supabase-js@2'
import { talentQuestions, type FieldOption, type PostingFieldRow } from '../_shared/talentQuestions.ts'

// Talent Apply's screening questions for one post: the same questions the
// careers form asks (every row of the post, any source, or the questions kept in
// the post itself), uploads left out. Rules in _shared/talentQuestions.ts.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const postingId = new URL(req.url).searchParams.get('posting_id')
    if (!postingId) return json(400, { error: 'Missing posting_id parameter' })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { data: posting, error: postingError } = await supabase
      .from('job_postings')
      .select('id, details')
      .eq('id', postingId)
      .maybeSingle()
    if (postingError || !posting) return json(404, { error: 'Invalid posting_id' })

    const { data: rows, error: rowsError } = await supabase
      .from('job_posting_application_fields')
      .select('id, field_label, field_type, is_required, field_config')
      .eq('posting_id', postingId)
      .order('display_order', { ascending: true })
    if (rowsError) {
      console.error('[talent-questions] could not read the questions:', rowsError.message)
      return json(500, { error: 'Failed to read questions' })
    }

    const fields = (rows ?? []) as PostingFieldRow[]
    const choiceIds = fields
      .filter((f) => f.field_type === 'select' || f.field_type === 'checkbox_group')
      .map((f) => f.id)
    const optionsByField: Record<string, FieldOption[]> = {}
    if (choiceIds.length) {
      const { data: opts, error: optsError } = await supabase
        .from('posting_field_select_options')
        .select('posting_field_id, option_label, option_value')
        .in('posting_field_id', choiceIds)
        .order('display_order', { ascending: true })
      if (optsError) {
        console.error('[talent-questions] could not read the choices:', optsError.message)
        return json(500, { error: 'Failed to read questions' })
      }
      for (const o of (opts ?? []) as { posting_field_id: string; option_label: string; option_value: string }[]) {
        ;(optionsByField[o.posting_field_id] ??= []).push({ value: o.option_value, label: o.option_label })
      }
    }

    const details = (posting as { details?: Record<string, unknown> | null }).details ?? {}
    return json(200, talentQuestions(fields, optionsByField, details.application_fields))
  } catch (error) {
    console.error('[talent-questions] failed:', (error as Error).message)
    return json(500, { error: 'Failed to read questions' })
  }
})
