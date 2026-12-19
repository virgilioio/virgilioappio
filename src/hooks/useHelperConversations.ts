import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'

/**
 * How many of your Gio Helper conversations made, continued or filed this Find search
 * (2026-12-19). Your own only (helper_run_projects and helper_runs read own); deleted
 * conversations don't count. Nothing shows while it loads or if it can't be read.
 */
export function useHelperConversations(projectId: string | null | undefined) {
  return useQuery({
    queryKey: ['helper-conversations', projectId],
    enabled: !!projectId,
    staleTime: 60_000,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase
        .from('helper_run_projects')
        .select('run_id, helper_runs!inner ( removed_at )')
        .eq('project_id', projectId as string)
        .is('helper_runs.removed_at', null)
      if (error) throw error
      return new Set((data ?? []).map((r) => r.run_id)).size
    },
  })
}

/** "Worked on in one of your Gio Helper conversations", "in 3 of …", or nothing for none. */
export function helperConversationsText(n: number | undefined): string | null {
  if (!n) return null
  return `Worked on in ${n === 1 ? 'one' : n} of your Gio Helper conversations`
}
