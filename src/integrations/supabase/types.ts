export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      _archived_external_candidate_matches: {
        Row: {
          archived_at: string | null
          candidate_name: string | null
          collected_at: string | null
          created_at: string | null
          current_company: string | null
          current_title: string | null
          email: string | null
          id: string | null
          internal_candidate_id: string | null
          is_collected: boolean | null
          job_id: string | null
          linkedin_url: string | null
          location_city: string | null
          location_country: string | null
          match_score: number | null
          organization_id: string | null
          phone: string | null
          provider: string | null
          provider_id: string | null
          raw_data: Json | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          candidate_name?: string | null
          collected_at?: string | null
          created_at?: string | null
          current_company?: string | null
          current_title?: string | null
          email?: string | null
          id?: string | null
          internal_candidate_id?: string | null
          is_collected?: boolean | null
          job_id?: string | null
          linkedin_url?: string | null
          location_city?: string | null
          location_country?: string | null
          match_score?: number | null
          organization_id?: string | null
          phone?: string | null
          provider?: string | null
          provider_id?: string | null
          raw_data?: Json | null
          updated_at?: string | null
        }
        Update: {
          archived_at?: string | null
          candidate_name?: string | null
          collected_at?: string | null
          created_at?: string | null
          current_company?: string | null
          current_title?: string | null
          email?: string | null
          id?: string | null
          internal_candidate_id?: string | null
          is_collected?: boolean | null
          job_id?: string | null
          linkedin_url?: string | null
          location_city?: string | null
          location_country?: string | null
          match_score?: number | null
          organization_id?: string | null
          phone?: string | null
          provider?: string | null
          provider_id?: string | null
          raw_data?: Json | null
          updated_at?: string | null
        }
        Relationships: []
      }
      _archived_org_credit_usage: {
        Row: {
          archived_at: string | null
          collect_limit: number | null
          collect_remaining: number | null
          created_at: string | null
          id: string | null
          last_refill_at: string | null
          next_refill_at: string | null
          organization_id: string | null
          search_limit: number | null
          search_remaining: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          collect_limit?: number | null
          collect_remaining?: number | null
          created_at?: string | null
          id?: string | null
          last_refill_at?: string | null
          next_refill_at?: string | null
          organization_id?: string | null
          search_limit?: number | null
          search_remaining?: number | null
          updated_at?: string | null
        }
        Update: {
          archived_at?: string | null
          collect_limit?: number | null
          collect_remaining?: number | null
          created_at?: string | null
          id?: string | null
          last_refill_at?: string | null
          next_refill_at?: string | null
          organization_id?: string | null
          search_limit?: number | null
          search_remaining?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      _archived_sourcing_events: {
        Row: {
          archived_at: string | null
          created_at: string | null
          credit_type: string | null
          credits_used: number | null
          error_message: string | null
          event_type: string | null
          id: string | null
          job_id: string | null
          organization_id: string | null
          performed_by: string | null
          provider: string | null
          query_params: Json | null
          results_count: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string | null
          credit_type?: string | null
          credits_used?: number | null
          error_message?: string | null
          event_type?: string | null
          id?: string | null
          job_id?: string | null
          organization_id?: string | null
          performed_by?: string | null
          provider?: string | null
          query_params?: Json | null
          results_count?: number | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string | null
          credit_type?: string | null
          credits_used?: number | null
          error_message?: string | null
          event_type?: string | null
          id?: string | null
          job_id?: string | null
          organization_id?: string | null
          performed_by?: string | null
          provider?: string | null
          query_params?: Json | null
          results_count?: number | null
        }
        Relationships: []
      }
      academy_access_requests: {
        Row: {
          academy_org_id: string
          detail: string | null
          email: string
          member_id: string | null
          outcome: string
          received_at: string
          request_id: string
          role: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          academy_org_id: string
          detail?: string | null
          email: string
          member_id?: string | null
          outcome: string
          received_at?: string
          request_id: string
          role?: string | null
          tenant_id?: string | null
        }
        Update: {
          academy_org_id?: string
          detail?: string | null
          email?: string
          member_id?: string | null
          outcome?: string
          received_at?: string
          request_id?: string
          role?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_access_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_hires: {
        Row: {
          academy_email: string | null
          association_id: string
          candidate_id: string
          created_at: string
          employee_code: string | null
          id: string
          job_id: string
          joined_at: string | null
          last_key: string
          sent_at: string
          sent_by: string | null
          sent_count: number
          setup_at: string | null
          setup_done: number | null
          setup_next: string | null
          setup_total: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          academy_email?: string | null
          association_id: string
          candidate_id: string
          created_at?: string
          employee_code?: string | null
          id?: string
          job_id: string
          joined_at?: string | null
          last_key: string
          sent_at?: string
          sent_by?: string | null
          sent_count?: number
          setup_at?: string | null
          setup_done?: number | null
          setup_next?: string | null
          setup_total?: number | null
          tenant_id: string
        }
        Update: {
          academy_email?: string | null
          association_id?: string
          candidate_id?: string
          created_at?: string
          employee_code?: string | null
          id?: string
          job_id?: string
          joined_at?: string | null
          last_key?: string
          sent_at?: string
          sent_by?: string | null
          sent_count?: number
          setup_at?: string | null
          setup_done?: number | null
          setup_next?: string | null
          setup_total?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_hires_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: true
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_hires_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_hires_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_hires_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_links: {
        Row: {
          academy_org_id: string
          linked_at: string
          organization_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          academy_org_id: string
          linked_at?: string
          organization_id: string
          tenant_id: string
        }
        Update: {
          academy_org_id?: string
          linked_at?: string
          organization_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_profiles: {
        Row: {
          answer: string | null
          answer_detail: string | null
          answered_at: string | null
          created_at: string
          email: string
          last_key: string
          parts: string[]
          sent_at: string
          sent_by: string | null
          sent_count: number
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answer_detail?: string | null
          answered_at?: string | null
          created_at?: string
          email: string
          last_key: string
          parts?: string[]
          sent_at?: string
          sent_by?: string | null
          sent_count?: number
          tenant_id: string
          user_id: string
        }
        Update: {
          answer?: string | null
          answer_detail?: string | null
          answered_at?: string | null
          created_at?: string
          email?: string
          last_key?: string
          parts?: string[]
          sent_at?: string
          sent_by?: string | null
          sent_count?: number
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          created_at: string
          description: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: Json | null
          organization_id: string | null
          tenant_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          created_at?: string
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          organization_id?: string | null
          tenant_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          activity_type?: Database["public"]["Enums"]["activity_type"]
          created_at?: string
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          organization_id?: string | null
          tenant_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversations: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          initial_prompt: string
          is_ready_for_creation: boolean
          sourcing_project_id: string | null
          status: Database["public"]["Enums"]["conversation_status"]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          initial_prompt: string
          is_ready_for_creation?: boolean
          sourcing_project_id?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          initial_prompt?: string
          is_ready_for_creation?: boolean
          sourcing_project_id?: string | null
          status?: Database["public"]["Enums"]["conversation_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_sourcing_project_id_fkey"
            columns: ["sourcing_project_id"]
            isOneToOne: true
            referencedRelation: "sourcing_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apollo_credit_ledger: {
        Row: {
          candidate_id: string | null
          created_at: string
          credits: number
          estimated: boolean
          id: string
          kind: string
          note: string | null
          people: number
          sourcing_project_id: string | null
          tenant_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_id?: string | null
          created_at?: string
          credits: number
          estimated?: boolean
          id?: string
          kind: string
          note?: string | null
          people?: number
          sourcing_project_id?: string | null
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          candidate_id?: string | null
          created_at?: string
          credits?: number
          estimated?: boolean
          id?: string
          kind?: string
          note?: string | null
          people?: number
          sourcing_project_id?: string | null
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apollo_credit_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      apollo_credit_plans: {
        Row: {
          cycle_day: number
          monthly_credits: number
          refresh_cap_credits: number
          reserve_credits: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cycle_day: number
          monthly_credits: number
          refresh_cap_credits?: number
          reserve_credits?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cycle_day?: number
          monthly_credits?: number
          refresh_cap_credits?: number
          reserve_credits?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apollo_credit_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      application_fields: {
        Row: {
          accepted_file_types: string | null
          created_at: string
          created_by: string | null
          display_order: number
          field_label: string
          field_name: string
          field_type: Database["public"]["Enums"]["field_type"]
          help_text: string | null
          id: string
          is_core_field: boolean
          is_default: boolean
          is_required: boolean
          max_file_size_mb: number | null
          placeholder_text: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_label: string
          field_name: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_core_field?: boolean
          is_default?: boolean
          is_required?: boolean
          max_file_size_mb?: number | null
          placeholder_text?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_label?: string
          field_name?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_core_field?: boolean
          is_default?: boolean
          is_required?: boolean
          max_file_size_mb?: number | null
          placeholder_text?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_fields_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string | null
          id: string
          new_values: Json | null
          old_values: Json | null
          record_id: string | null
          table_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      automation_email_queue: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          job_candidate_association_id: string
          occurrence_number: number | null
          parent_queue_id: string | null
          scheduled_for: string
          sent_at: string | null
          stage_automation_email_id: string
          status: Database["public"]["Enums"]["queue_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          job_candidate_association_id: string
          occurrence_number?: number | null
          parent_queue_id?: string | null
          scheduled_for: string
          sent_at?: string | null
          stage_automation_email_id: string
          status?: Database["public"]["Enums"]["queue_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          job_candidate_association_id?: string
          occurrence_number?: number | null
          parent_queue_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          stage_automation_email_id?: string
          status?: Database["public"]["Enums"]["queue_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_email_queue_job_candidate_association_id_fkey"
            columns: ["job_candidate_association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_email_queue_parent_queue_id_fkey"
            columns: ["parent_queue_id"]
            isOneToOne: false
            referencedRelation: "automation_email_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_email_queue_stage_automation_email_id_fkey"
            columns: ["stage_automation_email_id"]
            isOneToOne: false
            referencedRelation: "stage_automation_emails"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_configurations: {
        Row: {
          available_days: number[] | null
          buffer_time_minutes: number | null
          created_at: string | null
          custom_event_title: string | null
          description: string | null
          display_name: string
          duration_minutes: number
          end_time: string
          id: string
          is_active: boolean | null
          max_days_ahead: number | null
          meeting_location: string | null
          min_notice_hours: number | null
          organization_id: string
          short_code: string
          start_interval_minutes: number | null
          start_time: string
          timezone: string
          updated_at: string | null
          user_id: string
          weekly_schedule: Json | null
        }
        ComputedFields: never
        Insert: {
          available_days?: number[] | null
          buffer_time_minutes?: number | null
          created_at?: string | null
          custom_event_title?: string | null
          description?: string | null
          display_name: string
          duration_minutes?: number
          end_time?: string
          id?: string
          is_active?: boolean | null
          max_days_ahead?: number | null
          meeting_location?: string | null
          min_notice_hours?: number | null
          organization_id: string
          short_code: string
          start_interval_minutes?: number | null
          start_time?: string
          timezone?: string
          updated_at?: string | null
          user_id: string
          weekly_schedule?: Json | null
        }
        Update: {
          available_days?: number[] | null
          buffer_time_minutes?: number | null
          created_at?: string | null
          custom_event_title?: string | null
          description?: string | null
          display_name?: string
          duration_minutes?: number
          end_time?: string
          id?: string
          is_active?: boolean | null
          max_days_ahead?: number | null
          meeting_location?: string | null
          min_notice_hours?: number | null
          organization_id?: string
          short_code?: string
          start_interval_minutes?: number | null
          start_time?: string
          timezone?: string
          updated_at?: string | null
          user_id?: string
          weekly_schedule?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_configurations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_event_types: {
        Row: {
          booking_config_id: string
          buffer_time_minutes: number
          color: string | null
          created_at: string | null
          custom_event_title: string | null
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean | null
          max_days_ahead: number
          meeting_location: string | null
          min_notice_hours: number
          slug: string
          sort_order: number | null
          start_interval_minutes: number | null
          timezone: string
          title: string
          updated_at: string | null
          weekly_schedule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          booking_config_id: string
          buffer_time_minutes?: number
          color?: string | null
          created_at?: string | null
          custom_event_title?: string | null
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean | null
          max_days_ahead?: number
          meeting_location?: string | null
          min_notice_hours?: number
          slug: string
          sort_order?: number | null
          start_interval_minutes?: number | null
          timezone?: string
          title: string
          updated_at?: string | null
          weekly_schedule?: NonNullable<Json>
        }
        Update: {
          booking_config_id?: string
          buffer_time_minutes?: number
          color?: string | null
          created_at?: string | null
          custom_event_title?: string | null
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean | null
          max_days_ahead?: number
          meeting_location?: string | null
          min_notice_hours?: number
          slug?: string
          sort_order?: number | null
          start_interval_minutes?: number | null
          timezone?: string
          title?: string
          updated_at?: string | null
          weekly_schedule?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "booking_event_types_booking_config_id_fkey"
            columns: ["booking_config_id"]
            isOneToOne: false
            referencedRelation: "booking_configurations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_link_tokens: {
        Row: {
          association_id: string | null
          booking_config_ids: string[] | null
          candidate_email: string | null
          candidate_id: string | null
          candidate_name: string | null
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          jhs_id: string | null
          job_id: string | null
          job_title: string | null
          scheduling_mode: string
          short_code: string | null
          stage_name: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          association_id?: string | null
          booking_config_ids?: string[] | null
          candidate_email?: string | null
          candidate_id?: string | null
          candidate_name?: string | null
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          jhs_id?: string | null
          job_id?: string | null
          job_title?: string | null
          scheduling_mode?: string
          short_code?: string | null
          stage_name?: string | null
          token: string
        }
        Update: {
          association_id?: string | null
          booking_config_ids?: string[] | null
          candidate_email?: string | null
          candidate_id?: string | null
          candidate_name?: string | null
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          jhs_id?: string | null
          job_id?: string | null
          job_title?: string | null
          scheduling_mode?: string
          short_code?: string | null
          stage_name?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_link_tokens_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_link_tokens_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_link_tokens_jhs_id_fkey"
            columns: ["jhs_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_link_tokens_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_identities: {
        Row: {
          access_token: string
          created_at: string | null
          display_name: string | null
          email_address: string
          encrypted_refresh_token: string
          id: string
          is_active: boolean | null
          last_sync_at: string | null
          last_webhook_renewal: string | null
          provider: string
          sync_error_message: string | null
          sync_status: string | null
          tenant_id: string
          token_expires_at: string
          updated_at: string | null
          user_id: string
          webhook_channel_id: string | null
          webhook_expiration: string | null
          webhook_resource_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string | null
          display_name?: string | null
          email_address: string
          encrypted_refresh_token: string
          id?: string
          is_active?: boolean | null
          last_sync_at?: string | null
          last_webhook_renewal?: string | null
          provider: string
          sync_error_message?: string | null
          sync_status?: string | null
          tenant_id: string
          token_expires_at: string
          updated_at?: string | null
          user_id: string
          webhook_channel_id?: string | null
          webhook_expiration?: string | null
          webhook_resource_id?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string | null
          display_name?: string | null
          email_address?: string
          encrypted_refresh_token?: string
          id?: string
          is_active?: boolean | null
          last_sync_at?: string | null
          last_webhook_renewal?: string | null
          provider?: string
          sync_error_message?: string | null
          sync_status?: string | null
          tenant_id?: string
          token_expires_at?: string
          updated_at?: string | null
          user_id?: string
          webhook_channel_id?: string | null
          webhook_expiration?: string | null
          webhook_resource_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_identities_tenant_id_new_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_application_limits: {
        Row: {
          applied_at: string
          candidate_email: string
          created_at: string
          id: string
          job_id: string
          organization_id: string
          posting_id: string | null
          status: string
          status_updated_at: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          candidate_email: string
          created_at?: string
          id?: string
          job_id: string
          organization_id: string
          posting_id?: string | null
          status?: string
          status_updated_at?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          applied_at?: string
          candidate_email?: string
          created_at?: string
          id?: string
          job_id?: string
          organization_id?: string
          posting_id?: string | null
          status?: string
          status_updated_at?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_application_limits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_application_responses: {
        Row: {
          candidate_id: string
          created_at: string
          field_label: string
          field_name: string
          field_type: string
          field_value: string | null
          id: string
          job_id: string
          posting_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          field_label: string
          field_name: string
          field_type: string
          field_value?: string | null
          id?: string
          job_id: string
          posting_id: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          field_label?: string
          field_name?: string
          field_type?: string
          field_value?: string | null
          id?: string
          job_id?: string
          posting_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      candidate_attachments: {
        Row: {
          candidate_id: string
          conversion_error: string | null
          conversion_status: string | null
          converted_at: string | null
          converted_pdf_url: string | null
          created_at: string | null
          file_name: string
          file_size_bytes: number | null
          file_type: string | null
          file_url: string
          id: string
          is_resume: boolean
          superseded_by: string | null
          updated_at: string | null
          uploaded_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          conversion_error?: string | null
          conversion_status?: string | null
          converted_at?: string | null
          converted_pdf_url?: string | null
          created_at?: string | null
          file_name: string
          file_size_bytes?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          is_resume?: boolean
          superseded_by?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          candidate_id?: string
          conversion_error?: string | null
          conversion_status?: string | null
          converted_at?: string | null
          converted_pdf_url?: string | null
          created_at?: string | null
          file_name?: string
          file_size_bytes?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          is_resume?: boolean
          superseded_by?: string | null
          updated_at?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "candidate_attachments_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_attachments_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "candidate_attachments"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_certifications: {
        Row: {
          candidate_id: string
          certification_name: string
          created_at: string | null
          id: string
          is_bootcamp: boolean | null
          issuing_organization: string | null
          updated_at: string | null
          year_obtained: number | null
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          certification_name: string
          created_at?: string | null
          id?: string
          is_bootcamp?: boolean | null
          issuing_organization?: string | null
          updated_at?: string | null
          year_obtained?: number | null
        }
        Update: {
          candidate_id?: string
          certification_name?: string
          created_at?: string | null
          id?: string
          is_bootcamp?: boolean | null
          issuing_organization?: string | null
          updated_at?: string | null
          year_obtained?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_certifications_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_comments: {
        Row: {
          author_email: string
          author_id: string
          candidate_id: string
          content: string
          created_at: string | null
          id: string
          is_private: boolean
          job_id: string | null
          organization_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          author_email?: string
          author_id: string
          candidate_id: string
          content: string
          created_at?: string | null
          id?: string
          is_private?: boolean
          job_id?: string | null
          organization_id: string
          updated_at?: string | null
        }
        Update: {
          author_email?: string
          author_id?: string
          candidate_id?: string
          content?: string
          created_at?: string | null
          id?: string
          is_private?: boolean
          job_id?: string | null
          organization_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_comments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_comments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_duplicate_decisions: {
        Row: {
          candidate_id: string
          created_at: string
          decided_by: string | null
          decision: string
          id: string
          match_email: string | null
          match_name: string | null
          match_phone: string | null
          other_candidate_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          decided_by?: string | null
          decision?: string
          id?: string
          match_email?: string | null
          match_name?: string | null
          match_phone?: string | null
          other_candidate_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          decided_by?: string | null
          decision?: string
          id?: string
          match_email?: string | null
          match_name?: string | null
          match_phone?: string | null
          other_candidate_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_duplicate_decisions_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_duplicate_decisions_other_candidate_id_fkey"
            columns: ["other_candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_education: {
        Row: {
          candidate_id: string
          created_at: string | null
          degree_type: string | null
          description: string | null
          education_level: string | null
          end_date: string | null
          field_of_study: string | null
          grade: string | null
          id: string
          institution_name: string
          start_date: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string | null
          degree_type?: string | null
          description?: string | null
          education_level?: string | null
          end_date?: string | null
          field_of_study?: string | null
          grade?: string | null
          id?: string
          institution_name: string
          start_date?: string | null
          updated_at?: string | null
        }
        Update: {
          candidate_id?: string
          created_at?: string | null
          degree_type?: string | null
          description?: string | null
          education_level?: string | null
          end_date?: string | null
          field_of_study?: string | null
          grade?: string | null
          id?: string
          institution_name?: string
          start_date?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_education_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_eeo_responses: {
        Row: {
          candidate_id: string
          created_at: string
          disability_status:
            | Database["public"]["Enums"]["eeo_disability_status"]
            | null
          gender: Database["public"]["Enums"]["eeo_gender"] | null
          id: string
          ip_hash: string | null
          job_posting_id: string | null
          race_ethnicity:
            | Database["public"]["Enums"]["eeo_race_ethnicity"]
            | null
          submitted_at: string
          tenant_id: string
          updated_at: string
          user_agent_hash: string | null
          veteran_status:
            | Database["public"]["Enums"]["eeo_veteran_status"]
            | null
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          disability_status?:
            | Database["public"]["Enums"]["eeo_disability_status"]
            | null
          gender?: Database["public"]["Enums"]["eeo_gender"] | null
          id?: string
          ip_hash?: string | null
          job_posting_id?: string | null
          race_ethnicity?:
            | Database["public"]["Enums"]["eeo_race_ethnicity"]
            | null
          submitted_at?: string
          tenant_id: string
          updated_at?: string
          user_agent_hash?: string | null
          veteran_status?:
            | Database["public"]["Enums"]["eeo_veteran_status"]
            | null
        }
        Update: {
          candidate_id?: string
          created_at?: string
          disability_status?:
            | Database["public"]["Enums"]["eeo_disability_status"]
            | null
          gender?: Database["public"]["Enums"]["eeo_gender"] | null
          id?: string
          ip_hash?: string | null
          job_posting_id?: string | null
          race_ethnicity?:
            | Database["public"]["Enums"]["eeo_race_ethnicity"]
            | null
          submitted_at?: string
          tenant_id?: string
          updated_at?: string
          user_agent_hash?: string | null
          veteran_status?:
            | Database["public"]["Enums"]["eeo_veteran_status"]
            | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_eeo_responses_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: true
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_list_items: {
        Row: {
          added_at: string
          added_by: string
          candidate_id: string
          id: string
          list_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by: string
          candidate_id: string
          id?: string
          list_id: string
        }
        Update: {
          added_at?: string
          added_by?: string
          candidate_id?: string
          id?: string
          list_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "candidate_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_list_messages: {
        Row: {
          author_user_id: string
          body: string
          id: string
          list_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          body: string
          id?: string
          list_id: string
          sent_at?: string
        }
        Update: {
          author_user_id?: string
          body?: string
          id?: string
          list_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_list_messages_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "candidate_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_list_reviewers: {
        Row: {
          access: Database["public"]["Enums"]["candidate_list_access"]
          id: string
          invited_at: string
          invited_by: string
          invited_email: string | null
          list_id: string
          notify_enabled: boolean
          status: Database["public"]["Enums"]["candidate_list_reviewer_status"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access?: Database["public"]["Enums"]["candidate_list_access"]
          id?: string
          invited_at?: string
          invited_by: string
          invited_email?: string | null
          list_id: string
          notify_enabled?: boolean
          status?: Database["public"]["Enums"]["candidate_list_reviewer_status"]
          user_id?: string | null
        }
        Update: {
          access?: Database["public"]["Enums"]["candidate_list_access"]
          id?: string
          invited_at?: string
          invited_by?: string
          invited_email?: string | null
          list_id?: string
          notify_enabled?: boolean
          status?: Database["public"]["Enums"]["candidate_list_reviewer_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_list_reviewers_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "candidate_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_lists: {
        Row: {
          block_screenshots: boolean
          created_at: string
          description: string | null
          expires_at: string | null
          id: string
          name: string
          notify_on_activity: boolean
          owner_user_id: string
          share_link_active: boolean
          slug: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_screenshots?: boolean
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          name: string
          notify_on_activity?: boolean
          owner_user_id: string
          share_link_active?: boolean
          slug: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          block_screenshots?: boolean
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          name?: string
          notify_on_activity?: boolean
          owner_user_id?: string
          share_link_active?: boolean
          slug?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      candidate_reminders: {
        Row: {
          candidate_id: string
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          due_at: string
          id: string
          is_team_visible: boolean
          job_id: string | null
          organization_id: string
          subject: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_at: string
          id?: string
          is_team_visible?: boolean
          job_id?: string | null
          organization_id: string
          subject: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_at?: string
          id?: string
          is_team_visible?: boolean
          job_id?: string | null
          organization_id?: string
          subject?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_reminders_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_reminders_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_reminders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidate_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_reply_alerts: {
        Row: {
          action_url: string
          attempts: number
          candidate_id: string
          claimed_at: string | null
          created_at: string
          email_log_id: string
          error: string | null
          id: string
          job_id: string | null
          send_after: string
          sent_at: string | null
          tenant_id: string | null
          thread_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url: string
          attempts?: number
          candidate_id: string
          claimed_at?: string | null
          created_at?: string
          email_log_id: string
          error?: string | null
          id?: string
          job_id?: string | null
          send_after?: string
          sent_at?: string | null
          tenant_id?: string | null
          thread_key: string
          user_id: string
        }
        Update: {
          action_url?: string
          attempts?: number
          candidate_id?: string
          claimed_at?: string | null
          created_at?: string
          email_log_id?: string
          error?: string | null
          id?: string
          job_id?: string | null
          send_after?: string
          sent_at?: string | null
          tenant_id?: string | null
          thread_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_reply_alerts_email_log_id_fkey"
            columns: ["email_log_id"]
            isOneToOne: false
            referencedRelation: "email_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_sources: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          source: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_sources_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_tags: {
        Row: {
          candidate_id: string
          tag_id: string
          tagged_at: string
          tagged_by: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          tag_id: string
          tagged_at?: string
          tagged_by?: string | null
          tenant_id: string
        }
        Update: {
          candidate_id?: string
          tag_id?: string
          tagged_at?: string
          tagged_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "candidate_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_transfers: {
        Row: {
          merged: boolean
          source_candidate_id: string
          target_candidate_id: string
          target_tenant_id: string
          transferred_at: string
        }
        ComputedFields: never
        Insert: {
          merged: boolean
          source_candidate_id: string
          target_candidate_id: string
          target_tenant_id: string
          transferred_at?: string
        }
        Update: {
          merged?: boolean
          source_candidate_id?: string
          target_candidate_id?: string
          target_tenant_id?: string
          transferred_at?: string
        }
        Relationships: []
      }
      candidate_urls: {
        Row: {
          candidate_id: string
          created_at: string | null
          created_by: string | null
          icon_name: string
          id: string
          label: string
          updated_at: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string | null
          created_by?: string | null
          icon_name?: string
          id?: string
          label: string
          updated_at?: string | null
          url: string
        }
        Update: {
          candidate_id?: string
          created_at?: string | null
          created_by?: string | null
          icon_name?: string
          id?: string
          label?: string
          updated_at?: string | null
          url?: string
        }
        Relationships: []
      }
      candidate_work_experience: {
        Row: {
          candidate_id: string
          company_industry: string | null
          company_logo_url: string | null
          company_name: string
          company_size_category: string | null
          created_at: string | null
          description: string | null
          duration_months: number | null
          end_date: string | null
          id: string
          is_current: boolean | null
          job_title: string
          location: string | null
          skills_used: string[] | null
          standardized_title: string | null
          start_date: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          company_industry?: string | null
          company_logo_url?: string | null
          company_name: string
          company_size_category?: string | null
          created_at?: string | null
          description?: string | null
          duration_months?: number | null
          end_date?: string | null
          id?: string
          is_current?: boolean | null
          job_title: string
          location?: string | null
          skills_used?: string[] | null
          standardized_title?: string | null
          start_date?: string | null
          updated_at?: string | null
        }
        Update: {
          candidate_id?: string
          company_industry?: string | null
          company_logo_url?: string | null
          company_name?: string
          company_size_category?: string | null
          created_at?: string | null
          description?: string | null
          duration_months?: number | null
          end_date?: string | null
          id?: string
          is_current?: boolean | null
          job_title?: string
          location?: string | null
          skills_used?: string[] | null
          standardized_title?: string | null
          start_date?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidate_work_experience_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
        ]
      }
      candidates: {
        Row: {
          apollo_collected_at: string | null
          apollo_id: string | null
          auto_generated_skills: Json | null
          avg_tenure_months: number | null
          bio: string | null
          candidate_name: string
          company_count: number | null
          company_current: string | null
          contact_email: string | null
          contact_emails: string[] | null
          contact_phone: string | null
          contact_phones: string[] | null
          created_at: string
          created_by: string | null
          current_job_title: string | null
          deleted_at: string | null
          email: string | null
          email_status: string | null
          enriched_at: string | null
          enrichment_status: string | null
          external_application_id: string | null
          field_provenance: NonNullable<Json>
          functional_area: string | null
          id: string
          job_board_source: string | null
          keep_until: string | null
          last_skills_generation: string | null
          linkedin_slug: string | null
          linkedin_url: string | null
          location_city: string | null
          location_country: string | null
          location_state: string | null
          merged_at: string | null
          merged_by: string | null
          merged_into: string | null
          organization_id: string | null
          phone: string | null
          privacy_notice_at: string | null
          profile_refreshed_at: string | null
          profile_summary: string | null
          resume_generated_url: string | null
          resume_url: string | null
          retention_checked_at: string | null
          role_current: string | null
          salary_amount: number | null
          salary_currency: string | null
          salary_period: string | null
          seniority_level: string | null
          skills: string[] | null
          skills_metadata: Json | null
          social_profiles: Json | null
          source: string | null
          specialization: string | null
          standardized_skills: string[] | null
          standardized_title: string | null
          status: string | null
          tenant_id: string | null
          updated_at: string
          years_experience: number | null
          years_in_leadership: number | null
          years_in_specialization: number | null
          candidate_identity_keys: {
            kind: string
            value: string
          } | null
        }
        ComputedFields: "candidate_identity_keys"
        Insert: {
          apollo_collected_at?: string | null
          apollo_id?: string | null
          auto_generated_skills?: Json | null
          avg_tenure_months?: number | null
          bio?: string | null
          candidate_name: string
          company_count?: number | null
          company_current?: string | null
          contact_email?: string | null
          contact_emails?: string[] | null
          contact_phone?: string | null
          contact_phones?: string[] | null
          created_at?: string
          created_by?: string | null
          current_job_title?: string | null
          deleted_at?: string | null
          email?: string | null
          email_status?: string | null
          enriched_at?: string | null
          enrichment_status?: string | null
          external_application_id?: string | null
          field_provenance?: NonNullable<Json>
          functional_area?: string | null
          id?: string
          job_board_source?: string | null
          keep_until?: string | null
          last_skills_generation?: string | null
          linkedin_slug?: never
          linkedin_url?: string | null
          location_city?: string | null
          location_country?: string | null
          location_state?: string | null
          merged_at?: string | null
          merged_by?: string | null
          merged_into?: string | null
          organization_id?: string | null
          phone?: string | null
          privacy_notice_at?: string | null
          profile_refreshed_at?: string | null
          profile_summary?: string | null
          resume_generated_url?: string | null
          resume_url?: string | null
          retention_checked_at?: string | null
          role_current?: string | null
          salary_amount?: number | null
          salary_currency?: string | null
          salary_period?: string | null
          seniority_level?: string | null
          skills?: string[] | null
          skills_metadata?: Json | null
          social_profiles?: Json | null
          source?: string | null
          specialization?: string | null
          standardized_skills?: string[] | null
          standardized_title?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          years_experience?: number | null
          years_in_leadership?: number | null
          years_in_specialization?: number | null
        }
        Update: {
          apollo_collected_at?: string | null
          apollo_id?: string | null
          auto_generated_skills?: Json | null
          avg_tenure_months?: number | null
          bio?: string | null
          candidate_name?: string
          company_count?: number | null
          company_current?: string | null
          contact_email?: string | null
          contact_emails?: string[] | null
          contact_phone?: string | null
          contact_phones?: string[] | null
          created_at?: string
          created_by?: string | null
          current_job_title?: string | null
          deleted_at?: string | null
          email?: string | null
          email_status?: string | null
          enriched_at?: string | null
          enrichment_status?: string | null
          external_application_id?: string | null
          field_provenance?: NonNullable<Json>
          functional_area?: string | null
          id?: string
          job_board_source?: string | null
          keep_until?: string | null
          last_skills_generation?: string | null
          linkedin_slug?: never
          linkedin_url?: string | null
          location_city?: string | null
          location_country?: string | null
          location_state?: string | null
          merged_at?: string | null
          merged_by?: string | null
          merged_into?: string | null
          organization_id?: string | null
          phone?: string | null
          privacy_notice_at?: string | null
          profile_refreshed_at?: string | null
          profile_summary?: string | null
          resume_generated_url?: string | null
          resume_url?: string | null
          retention_checked_at?: string | null
          role_current?: string | null
          salary_amount?: number | null
          salary_currency?: string | null
          salary_period?: string | null
          seniority_level?: string | null
          skills?: string[] | null
          skills_metadata?: Json | null
          social_profiles?: Json | null
          source?: string | null
          specialization?: string | null
          standardized_skills?: string[] | null
          standardized_title?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          years_experience?: number | null
          years_in_leadership?: number | null
          years_in_specialization?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "candidates_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      careers_page_settings: {
        Row: {
          company_slug: string
          company_website_url: string | null
          created_at: string | null
          created_by: string | null
          header_text: string | null
          id: string
          is_active: boolean | null
          logo_url: string | null
          page_title: string | null
          show_company_name: boolean | null
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_slug: string
          company_website_url?: string | null
          created_at?: string | null
          created_by?: string | null
          header_text?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          page_title?: string | null
          show_company_name?: boolean | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          company_slug?: string
          company_website_url?: string | null
          created_at?: string | null
          created_by?: string | null
          header_text?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          page_title?: string | null
          show_company_name?: boolean | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "careers_page_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rate_limits: {
        Row: {
          count: number
          created_at: string
          id: string
          scope: string
          scope_key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          id?: string
          scope: string
          scope_key: string
          window_start?: string
        }
        Update: {
          count?: number
          created_at?: string
          id?: string
          scope?: string
          scope_key?: string
          window_start?: string
        }
        Relationships: []
      }
      company_contacts: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          email: string
          full_name: string
          id: string
          is_primary: boolean
          phone: string | null
          role_title: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          email: string
          full_name: string
          id?: string
          is_primary?: boolean
          phone?: string | null
          role_title?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string
          id?: string
          is_primary?: boolean
          phone?: string | null
          role_title?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_templates: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          source: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: Json | null
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_purchases: {
        Row: {
          amount_cents: number
          bundle_type: string | null
          created_at: string | null
          credits_purchased: number
          credits_remaining: number
          id: string
          purchased_at: string | null
          purchased_by: string | null
          stripe_payment_id: string | null
          stripe_session_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          bundle_type?: string | null
          created_at?: string | null
          credits_purchased: number
          credits_remaining: number
          id?: string
          purchased_at?: string | null
          purchased_by?: string | null
          stripe_payment_id?: string | null
          stripe_session_id?: string | null
          tenant_id: string
        }
        Update: {
          amount_cents?: number
          bundle_type?: string | null
          created_at?: string | null
          credits_purchased?: number
          credits_remaining?: number
          id?: string
          purchased_at?: string | null
          purchased_by?: string | null
          stripe_payment_id?: string | null
          stripe_session_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_purchases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      currency_rate_overrides: {
        Row: {
          base_currency: string
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          note: string | null
          quote_currency: string
          rate: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_currency: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          quote_currency: string
          rate: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          base_currency?: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          quote_currency?: string
          rate?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      currency_rates: {
        Row: {
          base_currency: string
          created_at: string
          created_by: string | null
          id: string
          quote_currency: string
          rate: number
          rate_date: string
          source: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          base_currency: string
          created_at?: string
          created_by?: string | null
          id?: string
          quote_currency: string
          rate: number
          rate_date: string
          source?: string
          tenant_id: string
        }
        Update: {
          base_currency?: string
          created_at?: string
          created_by?: string | null
          id?: string
          quote_currency?: string
          rate?: number
          rate_date?: string
          source?: string
          tenant_id?: string
        }
        Relationships: []
      }
      dashboard_queue_dismissals: {
        Row: {
          dismissed_at: string
          id: string
          item_key: string
          snoozed_until: string | null
          tenant_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          id?: string
          item_key: string
          snoozed_until?: string | null
          tenant_id?: string | null
          user_id: string
        }
        Update: {
          dismissed_at?: string
          id?: string
          item_key?: string
          snoozed_until?: string | null
          tenant_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      deal_invoices: {
        Row: {
          created_at: string
          deal_id: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          kind: string | null
          mime_type: string | null
          tenant_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          kind?: string | null
          mime_type?: string | null
          tenant_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          deal_id?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          kind?: string | null
          mime_type?: string | null
          tenant_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          deal_id: string
          id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          deal_id: string
          id?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          deal_id?: string
          id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_notes_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_payments: {
        Row: {
          amount: number
          base_amount: number | null
          base_currency: string | null
          created_at: string
          created_by: string | null
          currency: string
          deal_id: string
          due_on: string | null
          fx_rate: number | null
          fx_rate_date: string | null
          fx_rate_source: string | null
          id: string
          invoice_id: string | null
          label: string | null
          method: string | null
          note: string | null
          paid_at: string | null
          status: Database["public"]["Enums"]["deal_payment_status"]
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          base_amount?: number | null
          base_currency?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id: string
          due_on?: string | null
          fx_rate?: number | null
          fx_rate_date?: string | null
          fx_rate_source?: string | null
          id?: string
          invoice_id?: string | null
          label?: string | null
          method?: string | null
          note?: string | null
          paid_at?: string | null
          status?: Database["public"]["Enums"]["deal_payment_status"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          base_amount?: number | null
          base_currency?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          deal_id?: string
          due_on?: string | null
          fx_rate?: number | null
          fx_rate_date?: string | null
          fx_rate_source?: string | null
          id?: string
          invoice_id?: string | null
          label?: string | null
          method?: string | null
          note?: string | null
          paid_at?: string | null
          status?: Database["public"]["Enums"]["deal_payment_status"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_payments_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "deal_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_stages: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          position: number
          stage_type: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          position?: number
          stage_type?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          position?: number
          stage_type?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      deals: {
        Row: {
          amount: number | null
          base_amount: number | null
          base_currency: string | null
          created_at: string
          created_by: string | null
          currency: string
          expected_close_date: string | null
          fx_locked_at: string | null
          fx_rate: number | null
          fx_rate_date: string | null
          fx_rate_source: string | null
          id: string
          lost_at: string | null
          lost_reason: string | null
          notes: string | null
          organization_id: string | null
          owner_id: string | null
          position: number
          probability: number | null
          source: string | null
          stage_changed_at: string
          stage_id: string | null
          tenant_id: string
          title: string
          updated_at: string
          won_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          base_amount?: number | null
          base_currency?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_close_date?: string | null
          fx_locked_at?: string | null
          fx_rate?: number | null
          fx_rate_date?: string | null
          fx_rate_source?: string | null
          id?: string
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          position?: number
          probability?: number | null
          source?: string | null
          stage_changed_at?: string
          stage_id?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          won_at?: string | null
        }
        Update: {
          amount?: number | null
          base_amount?: number | null
          base_currency?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_close_date?: string | null
          fx_locked_at?: string | null
          fx_rate?: number | null
          fx_rate_date?: string | null
          fx_rate_source?: string | null
          id?: string
          lost_at?: string | null
          lost_reason?: string | null
          notes?: string | null
          organization_id?: string | null
          owner_id?: string | null
          position?: number
          probability?: number | null
          source?: string | null
          stage_changed_at?: string
          stage_id?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          won_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "deal_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_archived: boolean
          is_system: boolean
          name: string
          slug: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_system?: boolean
          name: string
          slug: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          is_system?: boolean
          name?: string
          slug?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dossier_feedback: {
        Row: {
          created_at: string
          decision: string
          id: string
          note: string | null
          reasons: string[]
          sent_to: string | null
          share_id: string
          source: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision: string
          id?: string
          note?: string | null
          reasons?: string[]
          sent_to?: string | null
          share_id: string
          source?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          decision?: string
          id?: string
          note?: string | null
          reasons?: string[]
          sent_to?: string | null
          share_id?: string
          source?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dossier_feedback_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: true
            referencedRelation: "dossier_shares"
            referencedColumns: ["id"]
          },
        ]
      }
      dossier_shares: {
        Row: {
          association_id: string
          created_at: string
          created_by: string | null
          deactivated_at: string | null
          deactivated_reason: string | null
          id: string
          is_public: boolean
          last_viewed_at: string | null
          sent_to: string | null
          token: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          association_id: string
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_reason?: string | null
          id?: string
          is_public?: boolean
          last_viewed_at?: string | null
          sent_to?: string | null
          token?: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          association_id?: string
          created_at?: string
          created_by?: string | null
          deactivated_at?: string | null
          deactivated_reason?: string | null
          id?: string
          is_public?: boolean
          last_viewed_at?: string | null
          sent_to?: string | null
          token?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "dossier_shares_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: true
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_logs: {
        Row: {
          attachments: Json | null
          bcc_addresses: string[] | null
          body_html: string | null
          body_text: string | null
          candidate_id: string | null
          cc_addresses: string[] | null
          clicked_at: string | null
          created_at: string
          direction: string
          error_message: string | null
          from_address: string
          gmail_labels: string[] | null
          headers: Json | null
          id: string
          in_reply_to: string | null
          is_read: boolean | null
          job_id: string | null
          mail_identity_id: string | null
          opened_at: string | null
          organization_id: string | null
          provider_message_id: string | null
          raw_message_data: Json | null
          received_at: string | null
          references_header: string | null
          replied_at: string | null
          rfc822_message_id: string | null
          sent_at: string | null
          snippet: string | null
          status: string
          subject: string
          tenant_id: string
          thread_id: string | null
          to_addresses: string[]
          updated_at: string
          user_id: string | null
          candidate_reply_recipients: string | null
        }
        ComputedFields: "candidate_reply_recipients"
        Insert: {
          attachments?: Json | null
          bcc_addresses?: string[] | null
          body_html?: string | null
          body_text?: string | null
          candidate_id?: string | null
          cc_addresses?: string[] | null
          clicked_at?: string | null
          created_at?: string
          direction: string
          error_message?: string | null
          from_address: string
          gmail_labels?: string[] | null
          headers?: Json | null
          id?: string
          in_reply_to?: string | null
          is_read?: boolean | null
          job_id?: string | null
          mail_identity_id?: string | null
          opened_at?: string | null
          organization_id?: string | null
          provider_message_id?: string | null
          raw_message_data?: Json | null
          received_at?: string | null
          references_header?: string | null
          replied_at?: string | null
          rfc822_message_id?: string | null
          sent_at?: string | null
          snippet?: string | null
          status?: string
          subject: string
          tenant_id: string
          thread_id?: string | null
          to_addresses: string[]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attachments?: Json | null
          bcc_addresses?: string[] | null
          body_html?: string | null
          body_text?: string | null
          candidate_id?: string | null
          cc_addresses?: string[] | null
          clicked_at?: string | null
          created_at?: string
          direction?: string
          error_message?: string | null
          from_address?: string
          gmail_labels?: string[] | null
          headers?: Json | null
          id?: string
          in_reply_to?: string | null
          is_read?: boolean | null
          job_id?: string | null
          mail_identity_id?: string | null
          opened_at?: string | null
          organization_id?: string | null
          provider_message_id?: string | null
          raw_message_data?: Json | null
          received_at?: string | null
          references_header?: string | null
          replied_at?: string | null
          rfc822_message_id?: string | null
          sent_at?: string | null
          snippet?: string | null
          status?: string
          subject?: string
          tenant_id?: string
          thread_id?: string | null
          to_addresses?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_mail_identity_id_fkey"
            columns: ["mail_identity_id"]
            isOneToOne: false
            referencedRelation: "user_mail_identities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_rate_limits: {
        Row: {
          created_at: string | null
          daily_count: number
          daily_limit: number
          day_resets_at: string
          hour_resets_at: string
          hourly_count: number
          hourly_limit: number
          id: string
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          daily_count?: number
          daily_limit?: number
          day_resets_at?: string
          hour_resets_at?: string
          hourly_count?: number
          hourly_limit?: number
          id?: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          daily_count?: number
          daily_limit?: number
          day_resets_at?: string
          hour_resets_at?: string
          hourly_count?: number
          hourly_limit?: number
          id?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_rate_limits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_suppression_list: {
        Row: {
          created_at: string | null
          email: string
          id: string
          reason: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          reason?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          reason?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_suppression_list_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
          source: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id?: string | null
          source?: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          source?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      failed_job_board_applications: {
        Row: {
          board_name: string
          created_at: string | null
          error_message: string | null
          id: string
          payload: Json | null
          posting_id: string | null
          resolved: boolean | null
          retry_count: number | null
        }
        ComputedFields: never
        Insert: {
          board_name: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          posting_id?: string | null
          resolved?: boolean | null
          retry_count?: number | null
        }
        Update: {
          board_name?: string
          created_at?: string | null
          error_message?: string | null
          id?: string
          payload?: Json | null
          posting_id?: string | null
          resolved?: boolean | null
          retry_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "failed_job_board_applications_posting_id_fkey"
            columns: ["posting_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      fit_analysis_queue: {
        Row: {
          association_id: string
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          next_attempt_at: string
          priority: number
          reason: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          association_id: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          priority?: number
          reason?: string
          status?: string
          updated_at?: string
        }
        Update: {
          association_id?: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          priority?: number
          reason?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fit_analysis_queue_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: true
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
        ]
      }
      fit_analysis_queue_control: {
        Row: {
          id: number
          lease_until: string | null
          paused_at: string | null
          paused_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          lease_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          lease_until?: string | null
          paused_at?: string | null
          paused_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fit_score_history: {
        Row: {
          association_id: string
          candidate_id: string
          changes_since_last: string | null
          confidence: string | null
          created_at: string
          dimensions: NonNullable<Json>
          generated_at: string
          id: string
          job_id: string
          must_haves: NonNullable<Json>
          score: number | null
          scoring: Json | null
          trigger: string
          version: number
        }
        ComputedFields: never
        Insert: {
          association_id: string
          candidate_id: string
          changes_since_last?: string | null
          confidence?: string | null
          created_at?: string
          dimensions?: NonNullable<Json>
          generated_at: string
          id?: string
          job_id: string
          must_haves?: NonNullable<Json>
          score?: number | null
          scoring?: Json | null
          trigger?: string
          version: number
        }
        Update: {
          association_id?: string
          candidate_id?: string
          changes_since_last?: string | null
          confidence?: string | null
          created_at?: string
          dimensions?: NonNullable<Json>
          generated_at?: string
          id?: string
          job_id?: string
          must_haves?: NonNullable<Json>
          score?: number | null
          scoring?: Json | null
          trigger?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fit_score_history_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_cities: {
        Row: {
          ascii_name: string | null
          country_code: string
          id: number
          latitude: number | null
          longitude: number | null
          name: string
          population: number
          region_code: string | null
          search_name: string | null
        }
        ComputedFields: never
        Insert: {
          ascii_name?: string | null
          country_code: string
          id: number
          latitude?: number | null
          longitude?: number | null
          name: string
          population?: number
          region_code?: string | null
          search_name?: never
        }
        Update: {
          ascii_name?: string | null
          country_code?: string
          id?: number
          latitude?: number | null
          longitude?: number | null
          name?: string
          population?: number
          region_code?: string | null
          search_name?: never
        }
        Relationships: []
      }
      geo_regions: {
        Row: {
          ascii_name: string | null
          code: string
          country_code: string
          geoname_id: number | null
          name: string
        }
        ComputedFields: never
        Insert: {
          ascii_name?: string | null
          code: string
          country_code: string
          geoname_id?: number | null
          name: string
        }
        Update: {
          ascii_name?: string | null
          code?: string
          country_code?: string
          geoname_id?: number | null
          name?: string
        }
        Relationships: []
      }
      helper_linkedin_ids: {
        Row: {
          id: string
          kind: string
          last_used_at: string | null
          learned_at: string
          learned_by: string | null
          linkedin_id: string
          name: string
          name_key: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          last_used_at?: string | null
          learned_at?: string
          learned_by?: string | null
          linkedin_id: string
          name: string
          name_key: string
          tenant_id: string
        }
        Update: {
          id?: string
          kind?: string
          last_used_at?: string | null
          learned_at?: string
          learned_by?: string | null
          linkedin_id?: string
          name?: string
          name_key?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helper_linkedin_ids_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      helper_outreach: {
        Row: {
          action: string
          candidate_id: string | null
          id: string
          linkedin_url: string | null
          person_name: string | null
          result: string
          run_id: string | null
          sent_at: string
          tenant_id: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          candidate_id?: string | null
          id?: string
          linkedin_url?: string | null
          person_name?: string | null
          result?: string
          run_id?: string | null
          sent_at?: string
          tenant_id: string
          text: string
          user_id: string
        }
        Update: {
          action?: string
          candidate_id?: string | null
          id?: string
          linkedin_url?: string | null
          person_name?: string | null
          result?: string
          run_id?: string | null
          sent_at?: string
          tenant_id?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helper_outreach_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      helper_run_projects: {
        Row: {
          first_at: string
          how: string
          last_at: string
          project_id: string
          run_id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          first_at?: string
          how: string
          last_at?: string
          project_id: string
          run_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          first_at?: string
          how?: string
          last_at?: string
          project_id?: string
          run_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helper_run_projects_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "helper_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helper_run_projects_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      helper_runs: {
        Row: {
          context: NonNullable<Json>
          created_at: string
          error: string | null
          finished_at: string | null
          goal: string
          id: string
          messages: NonNullable<Json>
          pending: Json | null
          permissions: NonNullable<Json>
          removed_at: string | null
          report: string | null
          status: string
          steps: NonNullable<Json>
          tenant_id: string
          updated_at: string
          usage: NonNullable<Json>
          user_id: string
          working_until: string | null
        }
        ComputedFields: never
        Insert: {
          context?: NonNullable<Json>
          created_at?: string
          error?: string | null
          finished_at?: string | null
          goal: string
          id?: string
          messages?: NonNullable<Json>
          pending?: Json | null
          permissions?: NonNullable<Json>
          removed_at?: string | null
          report?: string | null
          status?: string
          steps?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
          usage?: NonNullable<Json>
          user_id: string
          working_until?: string | null
        }
        Update: {
          context?: NonNullable<Json>
          created_at?: string
          error?: string | null
          finished_at?: string | null
          goal?: string
          id?: string
          messages?: NonNullable<Json>
          pending?: Json | null
          permissions?: NonNullable<Json>
          removed_at?: string | null
          report?: string | null
          status?: string
          steps?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
          usage?: NonNullable<Json>
          user_id?: string
          working_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "helper_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      home_task_items: {
        Row: {
          added_by: string | null
          attachment_id: string | null
          created_at: string
          home_task_id: string
          id: string
          kind: string
          label: string | null
          removed_at: string | null
          removed_by: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          attachment_id?: string | null
          created_at?: string
          home_task_id: string
          id?: string
          kind: string
          label?: string | null
          removed_at?: string | null
          removed_by?: string | null
          url?: string | null
        }
        Update: {
          added_by?: string | null
          attachment_id?: string | null
          created_at?: string
          home_task_id?: string
          id?: string
          kind?: string
          label?: string | null
          removed_at?: string | null
          removed_by?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "home_task_items_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "candidate_attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_task_items_home_task_id_fkey"
            columns: ["home_task_id"]
            isOneToOne: false
            referencedRelation: "home_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      home_tasks: {
        Row: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        ComputedFields: never
        Insert: {
          association_id: string
          candidate_id: string
          closed_at?: string | null
          closed_reason?: string | null
          code: string
          created_at?: string
          due_at?: string | null
          id?: string
          jhs_id: string
          job_id: string
          note?: string | null
          opened_at?: string | null
          reopened_at?: string | null
          sent_at?: string | null
          sent_by?: string | null
          shown_to_client?: boolean
          submitted_at?: string | null
          submitted_by_team?: string | null
          submitted_late?: boolean
          tenant_id: string
          updated_at?: string
          updated_submission_at?: string | null
        }
        Update: {
          association_id?: string
          candidate_id?: string
          closed_at?: string | null
          closed_reason?: string | null
          code?: string
          created_at?: string
          due_at?: string | null
          id?: string
          jhs_id?: string
          job_id?: string
          note?: string | null
          opened_at?: string | null
          reopened_at?: string | null
          sent_at?: string | null
          sent_by?: string | null
          shown_to_client?: boolean
          submitted_at?: string | null
          submitted_by_team?: string | null
          submitted_late?: boolean
          tenant_id?: string
          updated_at?: string
          updated_submission_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "home_tasks_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_tasks_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_tasks_jhs_id_fkey"
            columns: ["jhs_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_tasks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_thread_state: {
        Row: {
          done_at: string | null
          marked_unread: boolean
          read_at: string | null
          thread_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          done_at?: string | null
          marked_unread?: boolean
          read_at?: string | null
          thread_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          done_at?: string | null
          marked_unread?: boolean
          read_at?: string | null
          thread_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      integration_inbox: {
        Row: {
          created_at: string
          endpoint: string | null
          idempotency_key: string
          response: Json | null
          status_code: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint?: string | null
          idempotency_key: string
          response?: Json | null
          status_code?: number
        }
        Update: {
          created_at?: string
          endpoint?: string | null
          idempotency_key?: string
          response?: Json | null
          status_code?: number
        }
        Relationships: []
      }
      integration_outbox: {
        Row: {
          attempts: number
          created_at: string
          delivered_at: string | null
          event: string
          id: string
          idempotency_key: string
          last_error: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          target: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          event: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          next_attempt_at?: string
          payload: NonNullable<Json>
          target?: string
          tenant_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          delivered_at?: string | null
          event?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          target?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      interview_notes_lookups: {
        Row: {
          attempts: number
          booking_id: string
          created_at: string
          fireflies_id: string | null
          found: boolean | null
          last_at: string | null
          last_problem: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id: string
          created_at?: string
          fireflies_id?: string | null
          found?: boolean | null
          last_at?: string | null
          last_problem?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string
          created_at?: string
          fireflies_id?: string | null
          found?: boolean | null
          last_at?: string | null
          last_problem?: string | null
        }
        Relationships: []
      }
      interview_transcripts: {
        Row: {
          booking_id: string
          created_at: string
          duration_seconds: number | null
          external_id: string | null
          fetched_at: string | null
          language: string | null
          provider_summary: Json | null
          sentences: NonNullable<Json>
          source: string
          speakers: NonNullable<Json>
          status: string
          status_at: string
          status_reason: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          duration_seconds?: number | null
          external_id?: string | null
          fetched_at?: string | null
          language?: string | null
          provider_summary?: Json | null
          sentences?: NonNullable<Json>
          source: string
          speakers?: NonNullable<Json>
          status?: string
          status_at?: string
          status_reason?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          duration_seconds?: number | null
          external_id?: string | null
          fetched_at?: string | null
          language?: string | null
          provider_summary?: Json | null
          sentences?: NonNullable<Json>
          source?: string
          speakers?: NonNullable<Json>
          status?: string
          status_at?: string
          status_reason?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interview_transcripts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "scheduled_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string | null
          email: string
          id: string
          invite_expires_at: string
          invite_token: string | null
          invited_by: string | null
          organization_id: string
          system_role: string
          updated_at: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          invite_expires_at?: string
          invite_token?: string | null
          invited_by?: string | null
          organization_id: string
          system_role: string
          updated_at?: string | null
          used_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          invite_expires_at?: string
          invite_token?: string | null
          invited_by?: string | null
          organization_id?: string
          system_role?: string
          updated_at?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          deleted_at: string | null
          id: string
          job_id: string
          organization_id: string
          role: Database["public"]["Enums"]["job_assignment_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          job_id: string
          organization_id: string
          role?: Database["public"]["Enums"]["job_assignment_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          job_id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["job_assignment_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_assignments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_board_integrations: {
        Row: {
          api_key: string | null
          board_name: string
          created_at: string | null
          created_by: string | null
          feed_url: string | null
          id: string
          is_enabled: boolean | null
          questions_url: string | null
          settings: Json | null
          tenant_id: string
          updated_at: string | null
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          board_name: string
          created_at?: string | null
          created_by?: string | null
          feed_url?: string | null
          id?: string
          is_enabled?: boolean | null
          questions_url?: string | null
          settings?: Json | null
          tenant_id: string
          updated_at?: string | null
          webhook_url?: string | null
        }
        Update: {
          api_key?: string | null
          board_name?: string
          created_at?: string | null
          created_by?: string | null
          feed_url?: string | null
          id?: string
          is_enabled?: boolean | null
          questions_url?: string | null
          settings?: Json | null
          tenant_id?: string
          updated_at?: string | null
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_board_integrations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      job_briefings: {
        Row: {
          briefing: NonNullable<Json>
          generated_at: string
          job_id: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        ComputedFields: never
        Insert: {
          briefing: NonNullable<Json>
          generated_at?: string
          job_id: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
        }
        Update: {
          briefing?: NonNullable<Json>
          generated_at?: string
          job_id?: string
          snapshot?: NonNullable<Json>
          snapshot_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_briefings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_candidate_associations: {
        Row: {
          added_by: string | null
          ai_fit_analysis: Json | null
          ai_fit_confidence: string | null
          ai_fit_generated_at: string | null
          ai_fit_keep_proper_nouns: boolean
          ai_fit_output_language: string | null
          ai_fit_score: number | null
          ai_fit_version: number | null
          applied_at: string | null
          applied_via: string | null
          applied_via_detail: Json | null
          auto_rejected_rule: string | null
          booking_link_sent_at: string | null
          candidate_id: string
          client_verdict_resolved_at: string | null
          client_verdict_resolved_by: string | null
          created_at: string
          current_stage_id: string | null
          email_ingest_address: string | null
          email_ingest_code: string | null
          entered_stage_at: string | null
          hire_start_date: string | null
          hired_at: string | null
          hired_by: string | null
          id: string
          is_favorite: boolean
          job_id: string
          notes: string | null
          offered_at: string | null
          offered_by: string | null
          opening_id: string | null
          output_language: string | null
          pipeline_position: number | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_email_scheduled_for: string | null
          rejection_email_sent_at: string | null
          rejection_notes: string | null
          rejection_reason_id: string | null
          status: string | null
          updated_at: string
          whatsapp_template_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          ai_fit_analysis?: Json | null
          ai_fit_confidence?: string | null
          ai_fit_generated_at?: string | null
          ai_fit_keep_proper_nouns?: boolean
          ai_fit_output_language?: string | null
          ai_fit_score?: number | null
          ai_fit_version?: number | null
          applied_at?: string | null
          applied_via?: string | null
          applied_via_detail?: Json | null
          auto_rejected_rule?: string | null
          booking_link_sent_at?: string | null
          candidate_id: string
          client_verdict_resolved_at?: string | null
          client_verdict_resolved_by?: string | null
          created_at?: string
          current_stage_id?: string | null
          email_ingest_address?: string | null
          email_ingest_code?: string | null
          entered_stage_at?: string | null
          hire_start_date?: string | null
          hired_at?: string | null
          hired_by?: string | null
          id?: string
          is_favorite?: boolean
          job_id: string
          notes?: string | null
          offered_at?: string | null
          offered_by?: string | null
          opening_id?: string | null
          output_language?: string | null
          pipeline_position?: number | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_email_scheduled_for?: string | null
          rejection_email_sent_at?: string | null
          rejection_notes?: string | null
          rejection_reason_id?: string | null
          status?: string | null
          updated_at?: string
          whatsapp_template_sent_at?: string | null
        }
        Update: {
          added_by?: string | null
          ai_fit_analysis?: Json | null
          ai_fit_confidence?: string | null
          ai_fit_generated_at?: string | null
          ai_fit_keep_proper_nouns?: boolean
          ai_fit_output_language?: string | null
          ai_fit_score?: number | null
          ai_fit_version?: number | null
          applied_at?: string | null
          applied_via?: string | null
          applied_via_detail?: Json | null
          auto_rejected_rule?: string | null
          booking_link_sent_at?: string | null
          candidate_id?: string
          client_verdict_resolved_at?: string | null
          client_verdict_resolved_by?: string | null
          created_at?: string
          current_stage_id?: string | null
          email_ingest_address?: string | null
          email_ingest_code?: string | null
          entered_stage_at?: string | null
          hire_start_date?: string | null
          hired_at?: string | null
          hired_by?: string | null
          id?: string
          is_favorite?: boolean
          job_id?: string
          notes?: string | null
          offered_at?: string | null
          offered_by?: string | null
          opening_id?: string | null
          output_language?: string | null
          pipeline_position?: number | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_email_scheduled_for?: string | null
          rejection_email_sent_at?: string | null
          rejection_notes?: string | null
          rejection_reason_id?: string | null
          status?: string | null
          updated_at?: string
          whatsapp_template_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_candidate_associations_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_associations_current_stage_id_fkey"
            columns: ["current_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_associations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_associations_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_associations_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings_with_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_associations_rejection_reason_id_fkey"
            columns: ["rejection_reason_id"]
            isOneToOne: false
            referencedRelation: "rejection_reasons"
            referencedColumns: ["id"]
          },
        ]
      }
      job_candidate_stage_history: {
        Row: {
          association_id: string
          from_stage_id: string | null
          id: string
          moved_at: string
          moved_by: string
          note: string | null
          to_stage_id: string | null
        }
        ComputedFields: never
        Insert: {
          association_id: string
          from_stage_id?: string | null
          id?: string
          moved_at?: string
          moved_by?: string
          note?: string | null
          to_stage_id?: string | null
        }
        Update: {
          association_id?: string
          from_stage_id?: string | null
          id?: string
          moved_at?: string
          moved_by?: string
          note?: string | null
          to_stage_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_candidate_stage_history_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_candidate_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_digests: {
        Row: {
          attempts: number
          claimed_at: string | null
          content: NonNullable<Json>
          created_at: string
          day: string
          emailed_at: string | null
          error: string | null
          user_id: string
          wants_email: boolean
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          content: NonNullable<Json>
          created_at?: string
          day: string
          emailed_at?: string | null
          error?: string | null
          user_id: string
          wants_email?: boolean
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          day?: string
          emailed_at?: string | null
          error?: string | null
          user_id?: string
          wants_email?: boolean
        }
        Relationships: []
      }
      job_files: {
        Row: {
          created_at: string
          extracted_text: string | null
          file_name: string
          id: string
          job_id: string
          mime_type: string | null
          removed_at: string | null
          removed_by: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extracted_text?: string | null
          file_name: string
          id?: string
          job_id: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          extracted_text?: string | null
          file_name?: string
          id?: string
          job_id?: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      job_hiring_stages: {
        Row: {
          assessment_mode: string | null
          created_at: string
          created_by: string | null
          custom_stage_name: string | null
          home_task_brief: string | null
          home_task_due_days: number | null
          home_task_submit: string
          id: string
          interview_duration_minutes: number | null
          interview_format: string | null
          interviewer_scheduling_mode: string
          job_id: string
          position: number
          removed_at: string | null
          removed_automations: string[] | null
          removed_by: string | null
          require_scorecard: boolean
          scorecard_reminder_cadence: string
          scorecard_reminders_enabled: boolean
          sla_days: number | null
          sla_enabled: boolean
          stage_id: string
          stage_instructions: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_mode?: string | null
          created_at?: string
          created_by?: string | null
          custom_stage_name?: string | null
          home_task_brief?: string | null
          home_task_due_days?: number | null
          home_task_submit?: string
          id?: string
          interview_duration_minutes?: number | null
          interview_format?: string | null
          interviewer_scheduling_mode?: string
          job_id: string
          position: number
          removed_at?: string | null
          removed_automations?: string[] | null
          removed_by?: string | null
          require_scorecard?: boolean
          scorecard_reminder_cadence?: string
          scorecard_reminders_enabled?: boolean
          sla_days?: number | null
          sla_enabled?: boolean
          stage_id: string
          stage_instructions?: string | null
          updated_at?: string
        }
        Update: {
          assessment_mode?: string | null
          created_at?: string
          created_by?: string | null
          custom_stage_name?: string | null
          home_task_brief?: string | null
          home_task_due_days?: number | null
          home_task_submit?: string
          id?: string
          interview_duration_minutes?: number | null
          interview_format?: string | null
          interviewer_scheduling_mode?: string
          job_id?: string
          position?: number
          removed_at?: string | null
          removed_automations?: string[] | null
          removed_by?: string | null
          require_scorecard?: boolean
          scorecard_reminder_cadence?: string
          scorecard_reminders_enabled?: boolean
          sla_days?: number | null
          sla_enabled?: boolean
          stage_id?: string
          stage_instructions?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_hiring_stages_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_hiring_stages_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "job_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_openings: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          closed_with_job: boolean
          created_at: string
          fee_pct: number | null
          filled_at: string | null
          hired_association_id: string | null
          hired_salary_amount: number | null
          hired_salary_currency: string | null
          hired_salary_offer_id: string | null
          hired_salary_period: string | null
          id: string
          job_id: string
          opened_at: string | null
          position: number
          recruiter_user_id: string | null
          req_id: string
          sales_deal_id: string | null
          sales_line_id: string | null
          sourcer_user_id: string | null
          target_hire_date: string
          target_start_date: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_with_job?: boolean
          created_at?: string
          fee_pct?: number | null
          filled_at?: string | null
          hired_association_id?: string | null
          hired_salary_amount?: number | null
          hired_salary_currency?: string | null
          hired_salary_offer_id?: string | null
          hired_salary_period?: string | null
          id?: string
          job_id: string
          opened_at?: string | null
          position?: number
          recruiter_user_id?: string | null
          req_id: string
          sales_deal_id?: string | null
          sales_line_id?: string | null
          sourcer_user_id?: string | null
          target_hire_date: string
          target_start_date: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_with_job?: boolean
          created_at?: string
          fee_pct?: number | null
          filled_at?: string | null
          hired_association_id?: string | null
          hired_salary_amount?: number | null
          hired_salary_currency?: string | null
          hired_salary_offer_id?: string | null
          hired_salary_period?: string | null
          id?: string
          job_id?: string
          opened_at?: string | null
          position?: number
          recruiter_user_id?: string | null
          req_id?: string
          sales_deal_id?: string | null
          sales_line_id?: string | null
          sourcer_user_id?: string | null
          target_hire_date?: string
          target_start_date?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_openings_hired_association_id_fkey"
            columns: ["hired_association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_openings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_pipeline_shares: {
        Row: {
          client_can_respond: boolean
          created_at: string
          created_by: string | null
          from_stage_id: string | null
          id: string
          initials_only: boolean
          is_public: boolean
          job_id: string
          last_viewed_at: string | null
          share_application: boolean
          share_hired: boolean
          share_offers: boolean
          share_rejected: boolean
          show_client_status: boolean
          show_days: boolean
          show_employer: boolean
          show_fit_score: boolean
          show_reject_reason: boolean
          show_scorecards: boolean
          token: string
          updated_at: string
          view_count: number
          visible_stage_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          client_can_respond?: boolean
          created_at?: string
          created_by?: string | null
          from_stage_id?: string | null
          id?: string
          initials_only?: boolean
          is_public?: boolean
          job_id: string
          last_viewed_at?: string | null
          share_application?: boolean
          share_hired?: boolean
          share_offers?: boolean
          share_rejected?: boolean
          show_client_status?: boolean
          show_days?: boolean
          show_employer?: boolean
          show_fit_score?: boolean
          show_reject_reason?: boolean
          show_scorecards?: boolean
          token?: string
          updated_at?: string
          view_count?: number
          visible_stage_ids?: string[] | null
        }
        Update: {
          client_can_respond?: boolean
          created_at?: string
          created_by?: string | null
          from_stage_id?: string | null
          id?: string
          initials_only?: boolean
          is_public?: boolean
          job_id?: string
          last_viewed_at?: string | null
          share_application?: boolean
          share_hired?: boolean
          share_offers?: boolean
          share_rejected?: boolean
          show_client_status?: boolean
          show_days?: boolean
          show_employer?: boolean
          show_fit_score?: boolean
          show_reject_reason?: boolean
          show_scorecards?: boolean
          token?: string
          updated_at?: string
          view_count?: number
          visible_stage_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "job_pipeline_shares_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_pipeline_shares_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posting_application_fields: {
        Row: {
          accepted_file_types: string | null
          application_field_id: string | null
          column_span: number
          created_at: string
          display_order: number
          field_config: Json | null
          field_label: string
          field_name: string
          field_type: Database["public"]["Enums"]["field_type"]
          help_text: string | null
          id: string
          is_required: boolean
          max_file_size_mb: number | null
          placeholder_text: string | null
          posting_id: string
          source: Database["public"]["Enums"]["application_field_source"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string | null
          application_field_id?: string | null
          column_span?: number
          created_at?: string
          display_order?: number
          field_config?: Json | null
          field_label: string
          field_name: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          placeholder_text?: string | null
          posting_id: string
          source: Database["public"]["Enums"]["application_field_source"]
          updated_at?: string
        }
        Update: {
          accepted_file_types?: string | null
          application_field_id?: string | null
          column_span?: number
          created_at?: string
          display_order?: number
          field_config?: Json | null
          field_label?: string
          field_name?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          placeholder_text?: string | null
          posting_id?: string
          source?: Database["public"]["Enums"]["application_field_source"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_posting_application_fields_application_field_id_fkey"
            columns: ["application_field_id"]
            isOneToOne: false
            referencedRelation: "application_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_posting_application_fields_posting_id_fkey"
            columns: ["posting_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_posting_old_slugs: {
        Row: {
          posting_id: string
          replaced_at: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          posting_id: string
          replaced_at?: string
          slug: string
        }
        Update: {
          posting_id?: string
          replaced_at?: string
          slug?: string
        }
        Relationships: []
      }
      job_postings: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          details: NonNullable<Json>
          external_postings: Json | null
          id: string
          is_active: boolean
          job_id: string
          job_type: string | null
          location: string | null
          publish_to_talent: boolean | null
          slug: string
          syndication: NonNullable<Json>
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          details?: NonNullable<Json>
          external_postings?: Json | null
          id?: string
          is_active?: boolean
          job_id: string
          job_type?: string | null
          location?: string | null
          publish_to_talent?: boolean | null
          slug: string
          syndication?: NonNullable<Json>
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          details?: NonNullable<Json>
          external_postings?: Json | null
          id?: string
          is_active?: boolean
          job_id?: string
          job_type?: string | null
          location?: string | null
          publish_to_talent?: boolean | null
          slug?: string
          syndication?: NonNullable<Json>
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_sales_lines: {
        Row: {
          created_at: string
          deal_id: string
          fee_pct: number | null
          hires: number
          id: string
          job_id: string
          line_id: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id: string
          fee_pct?: number | null
          hires: number
          id?: string
          job_id: string
          line_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deal_id?: string
          fee_pct?: number | null
          hires?: number
          id?: string
          job_id?: string
          line_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_sales_lines_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_settings: {
        Row: {
          ai_summary: boolean
          auto_reject_below: boolean
          auto_reject_threshold: number
          auto_score: boolean
          daily_digest: boolean
          hiring_countries: string[]
          job_id: string
          notify_applications: boolean
          notify_stage_moves: boolean
          reject_outside_countries: boolean
          reject_salary_above: boolean
          reject_template_id: string | null
          salary_margin_pct: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ai_summary?: boolean
          auto_reject_below?: boolean
          auto_reject_threshold?: number
          auto_score?: boolean
          daily_digest?: boolean
          hiring_countries?: string[]
          job_id: string
          notify_applications?: boolean
          notify_stage_moves?: boolean
          reject_outside_countries?: boolean
          reject_salary_above?: boolean
          reject_template_id?: string | null
          salary_margin_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_summary?: boolean
          auto_reject_below?: boolean
          auto_reject_threshold?: number
          auto_score?: boolean
          daily_digest?: boolean
          hiring_countries?: string[]
          job_id?: string
          notify_applications?: boolean
          notify_stage_moves?: boolean
          reject_outside_countries?: boolean
          reject_salary_above?: boolean
          reject_template_id?: string | null
          salary_margin_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      job_stage_scorecards: {
        Row: {
          ai_recommendation: Json | null
          ai_suggested_rating: string | null
          association_id: string
          candidate_id: string
          created_at: string
          created_by: string
          general_overview: string | null
          gio_added_questions: NonNullable<Json>
          id: string
          is_ai_draft: boolean | null
          job_id: string
          moved_at: string | null
          moved_from_stage_name: string | null
          rating: Database["public"]["Enums"]["score_rating"]
          source_booking_id: string | null
          stage_instance_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_recommendation?: Json | null
          ai_suggested_rating?: string | null
          association_id: string
          candidate_id: string
          created_at?: string
          created_by: string
          general_overview?: string | null
          gio_added_questions?: NonNullable<Json>
          id?: string
          is_ai_draft?: boolean | null
          job_id: string
          moved_at?: string | null
          moved_from_stage_name?: string | null
          rating: Database["public"]["Enums"]["score_rating"]
          source_booking_id?: string | null
          stage_instance_id: string
          updated_at?: string
        }
        Update: {
          ai_recommendation?: Json | null
          ai_suggested_rating?: string | null
          association_id?: string
          candidate_id?: string
          created_at?: string
          created_by?: string
          general_overview?: string | null
          gio_added_questions?: NonNullable<Json>
          id?: string
          is_ai_draft?: boolean | null
          job_id?: string
          moved_at?: string | null
          moved_from_stage_name?: string | null
          rating?: Database["public"]["Enums"]["score_rating"]
          source_booking_id?: string | null
          stage_instance_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_stage_scorecards_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_stage_scorecards_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_stage_scorecards_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_stage_scorecards_source_booking_id_fkey"
            columns: ["source_booking_id"]
            isOneToOne: false
            referencedRelation: "scheduled_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_stage_scorecards_stage_instance_id_fkey"
            columns: ["stage_instance_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      job_stage_task_files: {
        Row: {
          created_at: string
          file_name: string
          id: string
          jhs_id: string
          job_id: string
          mime_type: string | null
          removed_at: string | null
          removed_by: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          jhs_id: string
          job_id: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          jhs_id?: string
          job_id?: string
          mime_type?: string | null
          removed_at?: string | null
          removed_by?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_stage_task_files_jhs_id_fkey"
            columns: ["jhs_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_stage_task_files_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_stages: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_default: boolean
          stage_description: string | null
          stage_name: string
          stage_priority: number | null
          stage_type: Database["public"]["Enums"]["stage_type_enum"]
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          stage_description?: string | null
          stage_name: string
          stage_priority?: number | null
          stage_type: Database["public"]["Enums"]["stage_type_enum"]
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          stage_description?: string | null
          stage_name?: string
          stage_priority?: number | null
          stage_type?: Database["public"]["Enums"]["stage_type_enum"]
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_stages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      job_suggested_candidates_cache: {
        Row: {
          ai_fit_analysis: Json | null
          ai_fit_confidence: string | null
          ai_fit_generated_at: string | null
          ai_fit_output_language: string | null
          ai_fit_rationale: string | null
          ai_fit_score: number
          candidate_id: string
          dossier_error: string | null
          dossier_status: string | null
          id: string
          job_id: string
          job_skills_hash: string
          scored_at: string | null
        }
        ComputedFields: never
        Insert: {
          ai_fit_analysis?: Json | null
          ai_fit_confidence?: string | null
          ai_fit_generated_at?: string | null
          ai_fit_output_language?: string | null
          ai_fit_rationale?: string | null
          ai_fit_score: number
          candidate_id: string
          dossier_error?: string | null
          dossier_status?: string | null
          id?: string
          job_id: string
          job_skills_hash: string
          scored_at?: string | null
        }
        Update: {
          ai_fit_analysis?: Json | null
          ai_fit_confidence?: string | null
          ai_fit_generated_at?: string | null
          ai_fit_output_language?: string | null
          ai_fit_rationale?: string | null
          ai_fit_score?: number
          candidate_id?: string
          dossier_error?: string | null
          dossier_status?: string | null
          id?: string
          job_id?: string
          job_skills_hash?: string
          scored_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_suggested_candidates_cache_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_suggested_candidates_cache_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_suggestion_dismissals: {
        Row: {
          candidate_id: string
          dismissed_at: string
          dismissed_by: string | null
          id: string
          job_id: string
          undone_at: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          dismissed_at?: string
          dismissed_by?: string | null
          id?: string
          job_id: string
          undone_at?: string | null
        }
        Update: {
          candidate_id?: string
          dismissed_at?: string
          dismissed_by?: string | null
          id?: string
          job_id?: string
          undone_at?: string | null
        }
        Relationships: []
      }
      jobs: {
        Row: {
          additional_locations: string[]
          auto_generated_skills: Json | null
          budget_currency: string
          budget_period: string
          budget_salary_max: number | null
          budget_salary_min: number | null
          close_note: string | null
          close_reason: string | null
          closed_at: string | null
          closed_by: string | null
          coordinator_user_id: string | null
          created_at: string | null
          created_by: string | null
          currency: string | null
          deleted_at: string | null
          department: string | null
          department_id: string | null
          description: string | null
          draft_source: string | null
          draft_step: number | null
          employment_type:
            | Database["public"]["Enums"]["job_employment_type"]
            | null
          hiring_team: Json | null
          id: string
          include_equity: boolean
          include_signing_bonus: boolean
          internal_title: string | null
          job_code: string
          job_level: string | null
          last_edited_by: string | null
          last_skills_generation: string | null
          location: string | null
          location_requirement: string
          max_years_experience: number | null
          min_years_experience: number | null
          must_have_skills: string[]
          normalization_metadata: Json | null
          organization_id: string
          output_language: string | null
          priority: Database["public"]["Enums"]["job_priority"]
          priority_keywords: Json | null
          reports_to_user_id: string | null
          salary_max: number | null
          salary_min: number | null
          salary_period: string | null
          sales_deal_id: string | null
          sales_deal_owner: string | null
          sales_deal_title: string | null
          sales_deal_url: string | null
          sales_deal_won_at: string | null
          sales_team: Json | null
          show_salary_public: boolean
          skill_priorities: NonNullable<Json>
          skills: string[] | null
          standardized_location: string | null
          standardized_skills: string[] | null
          standardized_title: string | null
          status: Database["public"]["Enums"]["job_status"]
          target_fill_date: string | null
          tenant_id: string
          title: string
          updated_at: string | null
          work_mode: Database["public"]["Enums"]["job_work_mode"] | null
        }
        ComputedFields: never
        Insert: {
          additional_locations?: string[]
          auto_generated_skills?: Json | null
          budget_currency?: string
          budget_period?: string
          budget_salary_max?: number | null
          budget_salary_min?: number | null
          close_note?: string | null
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          coordinator_user_id?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          deleted_at?: string | null
          department?: string | null
          department_id?: string | null
          description?: string | null
          draft_source?: never
          draft_step?: number | null
          employment_type?:
            | Database["public"]["Enums"]["job_employment_type"]
            | null
          hiring_team?: Json | null
          id?: string
          include_equity?: boolean
          include_signing_bonus?: boolean
          internal_title?: string | null
          job_code: string
          job_level?: string | null
          last_edited_by?: string | null
          last_skills_generation?: string | null
          location?: string | null
          location_requirement?: string
          max_years_experience?: number | null
          min_years_experience?: number | null
          must_have_skills?: string[]
          normalization_metadata?: Json | null
          organization_id: string
          output_language?: string | null
          priority?: Database["public"]["Enums"]["job_priority"]
          priority_keywords?: Json | null
          reports_to_user_id?: string | null
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string | null
          sales_deal_id?: string | null
          sales_deal_owner?: string | null
          sales_deal_title?: string | null
          sales_deal_url?: string | null
          sales_deal_won_at?: string | null
          sales_team?: Json | null
          show_salary_public?: boolean
          skill_priorities?: NonNullable<Json>
          skills?: string[] | null
          standardized_location?: string | null
          standardized_skills?: string[] | null
          standardized_title?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          target_fill_date?: string | null
          tenant_id: string
          title: string
          updated_at?: string | null
          work_mode?: Database["public"]["Enums"]["job_work_mode"] | null
        }
        Update: {
          additional_locations?: string[]
          auto_generated_skills?: Json | null
          budget_currency?: string
          budget_period?: string
          budget_salary_max?: number | null
          budget_salary_min?: number | null
          close_note?: string | null
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          coordinator_user_id?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          deleted_at?: string | null
          department?: string | null
          department_id?: string | null
          description?: string | null
          draft_source?: never
          draft_step?: number | null
          employment_type?:
            | Database["public"]["Enums"]["job_employment_type"]
            | null
          hiring_team?: Json | null
          id?: string
          include_equity?: boolean
          include_signing_bonus?: boolean
          internal_title?: string | null
          job_code?: string
          job_level?: string | null
          last_edited_by?: string | null
          last_skills_generation?: string | null
          location?: string | null
          location_requirement?: string
          max_years_experience?: number | null
          min_years_experience?: number | null
          must_have_skills?: string[]
          normalization_metadata?: Json | null
          organization_id?: string
          output_language?: string | null
          priority?: Database["public"]["Enums"]["job_priority"]
          priority_keywords?: Json | null
          reports_to_user_id?: string | null
          salary_max?: number | null
          salary_min?: number | null
          salary_period?: string | null
          sales_deal_id?: string | null
          sales_deal_owner?: string | null
          sales_deal_title?: string | null
          sales_deal_url?: string | null
          sales_deal_won_at?: string | null
          sales_team?: Json | null
          show_salary_public?: boolean
          skill_priorities?: NonNullable<Json>
          skills?: string[] | null
          standardized_location?: string | null
          standardized_skills?: string[] | null
          standardized_title?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          target_fill_date?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string | null
          work_mode?: Database["public"]["Enums"]["job_work_mode"] | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          accepted_invite_token: string | null
          calendar_color_index: number | null
          created_at: string | null
          id: string
          invitation_email_error: string | null
          invitation_email_sent_at: string | null
          invitation_email_status: string | null
          invite_expires_at: string | null
          invite_token: string | null
          invited_email: string | null
          organization_id: string
          system_role: Database["public"]["Enums"]["system_role"]
          tenant_id: string
          updated_at: string | null
          user_id: string | null
          user_status: string
          user_type: Database["public"]["Enums"]["user_type_enum"] | null
        }
        ComputedFields: never
        Insert: {
          accepted_invite_token?: string | null
          calendar_color_index?: number | null
          created_at?: string | null
          id?: string
          invitation_email_error?: string | null
          invitation_email_sent_at?: string | null
          invitation_email_status?: string | null
          invite_expires_at?: string | null
          invite_token?: string | null
          invited_email?: string | null
          organization_id: string
          system_role?: Database["public"]["Enums"]["system_role"]
          tenant_id: string
          updated_at?: string | null
          user_id?: string | null
          user_status?: string
          user_type?: Database["public"]["Enums"]["user_type_enum"] | null
        }
        Update: {
          accepted_invite_token?: string | null
          calendar_color_index?: number | null
          created_at?: string | null
          id?: string
          invitation_email_error?: string | null
          invitation_email_sent_at?: string | null
          invitation_email_status?: string | null
          invite_expires_at?: string | null
          invite_token?: string | null
          invited_email?: string | null
          organization_id?: string
          system_role?: Database["public"]["Enums"]["system_role"]
          tenant_id?: string
          updated_at?: string | null
          user_id?: string | null
          user_status?: string
          user_type?: Database["public"]["Enums"]["user_type_enum"] | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_members_user_profiles"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          application_batch_email: boolean
          application_batch_in_app: boolean
          application_batch_push: boolean
          candidate_reply_email: boolean
          candidate_reply_in_app: boolean
          candidate_reply_push: boolean
          daily_digest_email: boolean
          daily_digest_in_app: boolean
          daily_digest_push: boolean
          interview_event_email: boolean
          interview_event_in_app: boolean
          interview_event_push: boolean
          mention_email: boolean
          mention_in_app: boolean
          mention_push: boolean
          offer_event_email: boolean
          offer_event_in_app: boolean
          offer_event_push: boolean
          posting_status_email: boolean
          posting_status_in_app: boolean
          posting_status_push: boolean
          quiet_hours_enabled: boolean
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          quiet_hours_tz: string | null
          scorecard_submitted_email: boolean
          scorecard_submitted_in_app: boolean
          scorecard_submitted_push: boolean
          sound_on_mention: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_batch_email?: boolean
          application_batch_in_app?: boolean
          application_batch_push?: boolean
          candidate_reply_email?: boolean
          candidate_reply_in_app?: boolean
          candidate_reply_push?: boolean
          daily_digest_email?: boolean
          daily_digest_in_app?: boolean
          daily_digest_push?: boolean
          interview_event_email?: boolean
          interview_event_in_app?: boolean
          interview_event_push?: boolean
          mention_email?: boolean
          mention_in_app?: boolean
          mention_push?: boolean
          offer_event_email?: boolean
          offer_event_in_app?: boolean
          offer_event_push?: boolean
          posting_status_email?: boolean
          posting_status_in_app?: boolean
          posting_status_push?: boolean
          quiet_hours_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          quiet_hours_tz?: string | null
          scorecard_submitted_email?: boolean
          scorecard_submitted_in_app?: boolean
          scorecard_submitted_push?: boolean
          sound_on_mention?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          application_batch_email?: boolean
          application_batch_in_app?: boolean
          application_batch_push?: boolean
          candidate_reply_email?: boolean
          candidate_reply_in_app?: boolean
          candidate_reply_push?: boolean
          daily_digest_email?: boolean
          daily_digest_in_app?: boolean
          daily_digest_push?: boolean
          interview_event_email?: boolean
          interview_event_in_app?: boolean
          interview_event_push?: boolean
          mention_email?: boolean
          mention_in_app?: boolean
          mention_push?: boolean
          offer_event_email?: boolean
          offer_event_in_app?: boolean
          offer_event_push?: boolean
          posting_status_email?: boolean
          posting_status_in_app?: boolean
          posting_status_push?: boolean
          quiet_hours_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          quiet_hours_tz?: string | null
          scorecard_submitted_email?: boolean
          scorecard_submitted_in_app?: boolean
          scorecard_submitted_push?: boolean
          sound_on_mention?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string | null
          actor_avatar_url: string | null
          actor_name: string | null
          actor_user_id: string | null
          candidate_id: string | null
          category: Database["public"]["Enums"]["notification_category"]
          created_at: string
          entity_id: string | null
          entity_kind: string | null
          id: string
          job_id: string | null
          metadata: NonNullable<Json>
          preview: string | null
          read_at: string | null
          subtitle: string | null
          tenant_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          actor_avatar_url?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          candidate_id?: string | null
          category: Database["public"]["Enums"]["notification_category"]
          created_at?: string
          entity_id?: string | null
          entity_kind?: string | null
          id?: string
          job_id?: string | null
          metadata?: NonNullable<Json>
          preview?: string | null
          read_at?: string | null
          subtitle?: string | null
          tenant_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          actor_avatar_url?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          candidate_id?: string | null
          category?: Database["public"]["Enums"]["notification_category"]
          created_at?: string
          entity_id?: string | null
          entity_kind?: string | null
          id?: string
          job_id?: string | null
          metadata?: NonNullable<Json>
          preview?: string | null
          read_at?: string | null
          subtitle?: string | null
          tenant_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      offer_approval_chain_steps: {
        Row: {
          approver_user_id: string
          chain_id: string
          condition: string
          created_at: string
          id: string
          step_order: number
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          chain_id: string
          condition?: string
          created_at?: string
          id?: string
          step_order: number
        }
        Update: {
          approver_user_id?: string
          chain_id?: string
          condition?: string
          created_at?: string
          id?: string
          step_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "offer_approval_chain_steps_chain_id_fkey"
            columns: ["chain_id"]
            isOneToOne: false
            referencedRelation: "offer_approval_chains"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_approval_chains: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_enabled: boolean
          job_id: string
          mode: string
          organization_id: string
          rules: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_enabled?: boolean
          job_id: string
          mode?: string
          organization_id: string
          rules?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_enabled?: boolean
          job_id?: string
          mode?: string
          organization_id?: string
          rules?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_approval_chains_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_approval_chains_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_approval_notices: {
        Row: {
          approver_user_id: string
          attempts: number
          cancelled_at: string | null
          claimed_at: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          nudged_by: string | null
          request_id: string
          sent_at: string | null
          step_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          attempts?: number
          cancelled_at?: string | null
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          nudged_by?: string | null
          request_id: string
          sent_at?: string | null
          step_id: string
          tenant_id: string
        }
        Update: {
          approver_user_id?: string
          attempts?: number
          cancelled_at?: string | null
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          nudged_by?: string | null
          request_id?: string
          sent_at?: string | null
          step_id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      offer_approval_outcomes: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          error: string | null
          id: string
          kind: string
          last_approver_user_id: string | null
          request_id: string
          requester_user_id: string
          sent_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          last_approver_user_id?: string | null
          request_id: string
          requester_user_id: string
          sent_at?: string | null
          tenant_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          last_approver_user_id?: string | null
          request_id?: string
          requester_user_id?: string
          sent_at?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      offer_approval_request_steps: {
        Row: {
          approver_user_id: string
          condition: string
          created_at: string
          decided_at: string | null
          id: string
          notes: string | null
          request_id: string
          skip_reason: string | null
          status: string
          step_order: number
        }
        ComputedFields: never
        Insert: {
          approver_user_id: string
          condition?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          notes?: string | null
          request_id: string
          skip_reason?: string | null
          status?: string
          step_order: number
        }
        Update: {
          approver_user_id?: string
          condition?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          notes?: string | null
          request_id?: string
          skip_reason?: string | null
          status?: string
          step_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "offer_approval_request_steps_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "offer_approval_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_approval_requests: {
        Row: {
          candidate_id: string
          created_at: string
          current_step_order: number
          id: string
          job_id: string
          offer_letter_id: string
          organization_id: string
          requested_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          current_step_order?: number
          id?: string
          job_id: string
          offer_letter_id: string
          organization_id: string
          requested_by: string
          status?: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          current_step_order?: number
          id?: string
          job_id?: string
          offer_letter_id?: string
          organization_id?: string
          requested_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_approval_requests_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_approval_requests_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_approval_requests_offer_letter_id_fkey"
            columns: ["offer_letter_id"]
            isOneToOne: false
            referencedRelation: "offer_letters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_approval_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_field_select_options: {
        Row: {
          created_at: string
          display_order: number
          id: string
          offer_field_id: string
          option_label: string
          option_value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          offer_field_id: string
          option_label: string
          option_value: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          offer_field_id?: string
          option_label?: string
          option_value?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_field_select_options_offer_field_id_fkey"
            columns: ["offer_field_id"]
            isOneToOne: false
            referencedRelation: "offer_form_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_form_fields: {
        Row: {
          accepted_file_types: string | null
          created_at: string
          created_by: string | null
          display_order: number
          field_config: Json | null
          field_label: string
          field_name: string
          field_type: Database["public"]["Enums"]["field_type"]
          form_id: string
          help_text: string | null
          id: string
          is_required: boolean
          max_file_size_mb: number | null
          organization_id: string | null
          placeholder_text: string | null
          section_key: string | null
          triggers_approval_restart: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_config?: Json | null
          field_label: string
          field_name: string
          field_type?: Database["public"]["Enums"]["field_type"]
          form_id: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          organization_id?: string | null
          placeholder_text?: string | null
          section_key?: string | null
          triggers_approval_restart?: boolean
          updated_at?: string
        }
        Update: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_config?: Json | null
          field_label?: string
          field_name?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          form_id?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          organization_id?: string | null
          placeholder_text?: string | null
          section_key?: string | null
          triggers_approval_restart?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_form_fields_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "offer_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_form_fields_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_forms: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string | null
          sections: NonNullable<Json>
          source: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id?: string | null
          sections?: NonNullable<Json>
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string | null
          sections?: NonNullable<Json>
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_forms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_forms_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_letters: {
        Row: {
          candidate_id: string
          content: string | null
          created_at: string
          created_by: string | null
          expires_at: string | null
          field_values: Json | null
          form_id: string | null
          id: string
          job_id: string
          opening_id: string | null
          organization_id: string
          sent_at: string | null
          status: string
          template_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          field_values?: Json | null
          form_id?: string | null
          id?: string
          job_id: string
          opening_id?: string | null
          organization_id: string
          sent_at?: string | null
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          content?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          field_values?: Json | null
          form_id?: string | null
          id?: string
          job_id?: string
          opening_id?: string | null
          organization_id?: string
          sent_at?: string | null
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_letters_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "offer_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings_with_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_letters_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "offer_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_template_fields: {
        Row: {
          accepted_file_types: string | null
          created_at: string
          created_by: string | null
          display_order: number
          field_label: string
          field_name: string
          field_type: Database["public"]["Enums"]["field_type"]
          help_text: string | null
          id: string
          is_required: boolean
          max_file_size_mb: number | null
          organization_id: string | null
          placeholder_text: string | null
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_label: string
          field_name: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          organization_id?: string | null
          placeholder_text?: string | null
          template_id: string
          updated_at?: string
        }
        Update: {
          accepted_file_types?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number
          field_label?: string
          field_name?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          help_text?: string | null
          id?: string
          is_required?: boolean
          max_file_size_mb?: number | null
          organization_id?: string | null
          placeholder_text?: string | null
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_template_fields_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_template_fields_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "offer_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_templates: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_progress: {
        Row: {
          completed_at: string | null
          created_at: string | null
          dismissed: boolean | null
          dismissed_at: string | null
          id: string
          task_booking_configured: boolean | null
          task_booking_manual: boolean | null
          task_candidate_created: boolean | null
          task_candidate_manual: boolean | null
          task_google_connected: boolean | null
          task_google_manual: boolean | null
          task_job_created: boolean | null
          task_job_manual: boolean | null
          task_organization_created: boolean | null
          task_organization_manual: boolean | null
          task_profile_complete: boolean | null
          task_profile_manual: boolean | null
          task_team_invited: boolean | null
          task_team_manual: boolean | null
          tenant_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          dismissed?: boolean | null
          dismissed_at?: string | null
          id?: string
          task_booking_configured?: boolean | null
          task_booking_manual?: boolean | null
          task_candidate_created?: boolean | null
          task_candidate_manual?: boolean | null
          task_google_connected?: boolean | null
          task_google_manual?: boolean | null
          task_job_created?: boolean | null
          task_job_manual?: boolean | null
          task_organization_created?: boolean | null
          task_organization_manual?: boolean | null
          task_profile_complete?: boolean | null
          task_profile_manual?: boolean | null
          task_team_invited?: boolean | null
          task_team_manual?: boolean | null
          tenant_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          dismissed?: boolean | null
          dismissed_at?: string | null
          id?: string
          task_booking_configured?: boolean | null
          task_booking_manual?: boolean | null
          task_candidate_created?: boolean | null
          task_candidate_manual?: boolean | null
          task_google_connected?: boolean | null
          task_google_manual?: boolean | null
          task_job_created?: boolean | null
          task_job_manual?: boolean | null
          task_organization_created?: boolean | null
          task_organization_manual?: boolean | null
          task_profile_complete?: boolean | null
          task_profile_manual?: boolean | null
          task_team_invited?: boolean | null
          task_team_manual?: boolean | null
          tenant_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_tasks: {
        Row: {
          application_id: string
          created_at: string
          done: boolean
          due_date: string | null
          id: string
          label: string
          owner_label: string | null
          owner_user_id: string | null
          position: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          done?: boolean
          due_date?: string | null
          id?: string
          label: string
          owner_label?: string | null
          owner_user_id?: string | null
          position?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          done?: boolean
          due_date?: string | null
          id?: string
          label?: string
          owner_label?: string | null
          owner_user_id?: string | null
          position?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_tasks_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          account_owner_id: string | null
          billing_id: string | null
          company_size: string | null
          country: string | null
          created_at: string
          created_by: string | null
          default_output_language: string
          description: string | null
          hq_city: string | null
          id: string
          industry: string | null
          is_internal: boolean
          logo_url: string | null
          name: string
          org_kind: Database["public"]["Enums"]["org_kind_enum"]
          organization_type: string
          owner_assigned_at: string | null
          owner_id: string | null
          parent_organization_id: string | null
          plan_type: string | null
          renewal_date: string | null
          sales_company_id: string | null
          signup_source: string
          status: string
          suspended_at: string | null
          suspended_reason: string | null
          tags: string[] | null
          tenant_id: string
          tenant_type: string | null
          trial_end_date: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          account_owner_id?: string | null
          billing_id?: string | null
          company_size?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_output_language?: string
          description?: string | null
          hq_city?: string | null
          id?: string
          industry?: string | null
          is_internal?: boolean
          logo_url?: string | null
          name: string
          org_kind?: Database["public"]["Enums"]["org_kind_enum"]
          organization_type?: string
          owner_assigned_at?: string | null
          owner_id?: string | null
          parent_organization_id?: string | null
          plan_type?: string | null
          renewal_date?: string | null
          sales_company_id?: string | null
          signup_source?: string
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tags?: string[] | null
          tenant_id: string
          tenant_type?: string | null
          trial_end_date?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          account_owner_id?: string | null
          billing_id?: string | null
          company_size?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          default_output_language?: string
          description?: string | null
          hq_city?: string | null
          id?: string
          industry?: string | null
          is_internal?: boolean
          logo_url?: string | null
          name?: string
          org_kind?: Database["public"]["Enums"]["org_kind_enum"]
          organization_type?: string
          owner_assigned_at?: string | null
          owner_id?: string | null
          parent_organization_id?: string | null
          plan_type?: string | null
          renewal_date?: string | null
          sales_company_id?: string | null
          signup_source?: string
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tags?: string[] | null
          tenant_id?: string
          tenant_type?: string | null
          trial_end_date?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_organizations_created_by_profiles"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fk_organizations_owner_profiles"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "organizations_parent_fk"
            columns: ["parent_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizations_tenant_fk"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      os_app_grants: {
        Row: {
          app_key: string
          granted_at: string
          granted_by: string | null
          id: string
          revoked_at: string | null
          revoked_by: string | null
          role: string
          status: string
          sync_error: string | null
          synced_at: string | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_key: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role: string
          status?: string
          sync_error?: string | null
          synced_at?: string | null
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_key?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role?: string
          status?: string
          sync_error?: string | null
          synced_at?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_app_grants_app_key_fkey"
            columns: ["app_key"]
            isOneToOne: false
            referencedRelation: "os_apps"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "os_app_grants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_apps: {
        Row: {
          created_at: string
          key: string
          name: string
          roles: string[]
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          name: string
          roles: string[]
          sort_order?: number
        }
        Update: {
          created_at?: string
          key?: string
          name?: string
          roles?: string[]
          sort_order?: number
        }
        Relationships: []
      }
      os_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          app_key: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          subject_user_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          app_key?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          subject_user_id?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          app_key?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          subject_user_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_audit_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_bank_alerts: {
        Row: {
          attempts: number
          changed_by: string | null
          claimed_at: string | null
          created_at: string
          id: string
          kind: string
          label: string | null
          last_error: string | null
          sent_at: string | null
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          changed_by?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          last_error?: string | null
          sent_at?: string | null
          status?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          attempts?: number
          changed_by?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          last_error?: string | null
          sent_at?: string | null
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_bank_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_bundles: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          grants: NonNullable<Json>
          id: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          grants?: NonNullable<Json>
          id?: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          grants?: NonNullable<Json>
          id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_bundles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_adjustments: {
        Row: {
          added_at: string
          amount: number
          created_at: string
          currency: string
          id: string
          kind: string
          month: string
          person_email: string | null
          person_name: string | null
          reason: string
          sales_adjustment_id: string
          sales_payout_id: string | null
          sales_sent_at: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_at: string
          amount: number
          created_at?: string
          currency: string
          id?: string
          kind: string
          month: string
          person_email?: string | null
          person_name?: string | null
          reason: string
          sales_adjustment_id: string
          sales_payout_id?: string | null
          sales_sent_at: string
          status: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          added_at?: string
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          kind?: string
          month?: string
          person_email?: string | null
          person_name?: string | null
          reason?: string
          sales_adjustment_id?: string
          sales_payout_id?: string | null
          sales_sent_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_adjustments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_alerts: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          detail: NonNullable<Json>
          id: string
          kind: string
          last_error: string | null
          sent_at: string | null
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind?: string
          last_error?: string | null
          sent_at?: string | null
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_payouts: {
        Row: {
          approved_on: string | null
          created_at: string
          currency: string
          has_invoice_pdf: boolean
          has_own_invoice: boolean
          historical: boolean
          id: string
          invoice_due_on: string | null
          invoice_issued_on: string | null
          invoice_number: string | null
          items: NonNullable<Json>
          lines: number
          month: string
          note: string | null
          paid_on: string | null
          person_email: string | null
          person_name: string | null
          sales_credit_ids: string[]
          sales_payout_id: string
          sales_sent_at: string
          status: string
          tenant_id: string
          total: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_on?: string | null
          created_at?: string
          currency: string
          has_invoice_pdf?: boolean
          has_own_invoice?: boolean
          historical?: boolean
          id?: string
          invoice_due_on?: string | null
          invoice_issued_on?: string | null
          invoice_number?: string | null
          items?: NonNullable<Json>
          lines?: number
          month: string
          note?: string | null
          paid_on?: string | null
          person_email?: string | null
          person_name?: string | null
          sales_credit_ids?: string[]
          sales_payout_id: string
          sales_sent_at: string
          status: string
          tenant_id: string
          total: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          approved_on?: string | null
          created_at?: string
          currency?: string
          has_invoice_pdf?: boolean
          has_own_invoice?: boolean
          historical?: boolean
          id?: string
          invoice_due_on?: string | null
          invoice_issued_on?: string | null
          invoice_number?: string | null
          items?: NonNullable<Json>
          lines?: number
          month?: string
          note?: string | null
          paid_on?: string | null
          person_email?: string | null
          person_name?: string | null
          sales_credit_ids?: string[]
          sales_payout_id?: string
          sales_sent_at?: string
          status?: string
          tenant_id?: string
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_payouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_rates: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          note: string | null
          pct: number
          role_key: string
          sync_attempts: number
          sync_error: string | null
          sync_status: string
          synced_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          note?: string | null
          pct: number
          role_key: string
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          note?: string | null
          pct?: number
          role_key?: string
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_rates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_roles: {
        Row: {
          active: boolean
          built_in: boolean
          created_at: string
          created_by: string | null
          description: string | null
          holder_user_id: string | null
          id: string
          key: string
          label: string
          person_source: string
          position: number
          sync_attempts: number
          sync_error: string | null
          sync_status: string
          synced_at: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          built_in?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          holder_user_id?: string | null
          id?: string
          key: string
          label: string
          person_source: string
          position?: number
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          built_in?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          holder_user_id?: string | null
          id?: string
          key?: string
          label?: string
          person_source?: string
          position?: number
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_commission_rules: {
        Row: {
          amount: number | null
          applies_to: string
          basis: string
          client: string
          created_at: string
          created_by: string | null
          currency: string | null
          effective_from: string
          fees: string[] | null
          id: string
          months: number | null
          note: string | null
          partner_items: string
          payable_on: string
          pct: number | null
          role_id: string
          series_id: string
          stopped: boolean
          sync_attempts: number
          sync_error: string | null
          sync_status: string
          synced_at: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          applies_to: string
          basis: string
          client?: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          effective_from: string
          fees?: string[] | null
          id?: string
          months?: number | null
          note?: string | null
          partner_items?: string
          payable_on?: string
          pct?: number | null
          role_id: string
          series_id: string
          stopped?: boolean
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id: string
        }
        Update: {
          amount?: number | null
          applies_to?: string
          basis?: string
          client?: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          effective_from?: string
          fees?: string[] | null
          id?: string
          months?: number | null
          note?: string | null
          partner_items?: string
          payable_on?: string
          pct?: number | null
          role_id?: string
          series_id?: string
          stopped?: boolean
          sync_attempts?: number
          sync_error?: string | null
          sync_status?: string
          synced_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_commission_rules_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "os_commission_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_commission_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_earnings: {
        Row: {
          base_amount: number | null
          basis: string
          client_name: string | null
          collected_amount: number
          created_at: string
          currency: string
          deal_title: string | null
          earned_amount: number
          earned_on: string | null
          id: string
          invoice_amount: number | null
          invoice_number: string | null
          issued_on: string | null
          item_name: string | null
          job_id: string | null
          opening_id: string | null
          paid_on: string | null
          partner_name: string | null
          pending_amount: number
          person_email: string | null
          person_name: string | null
          request_number: string | null
          role_id: string | null
          role_key: string
          role_label: string
          sales_credit_id: string
          sales_request_id: string | null
          sales_sent_at: string
          share_pct: number
          source: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string | null
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          base_amount?: number | null
          basis?: string
          client_name?: string | null
          collected_amount?: number
          created_at?: string
          currency: string
          deal_title?: string | null
          earned_amount?: number
          earned_on?: string | null
          id?: string
          invoice_amount?: number | null
          invoice_number?: string | null
          issued_on?: string | null
          item_name?: string | null
          job_id?: string | null
          opening_id?: string | null
          paid_on?: string | null
          partner_name?: string | null
          pending_amount?: number
          person_email?: string | null
          person_name?: string | null
          request_number?: string | null
          role_id?: string | null
          role_key: string
          role_label: string
          sales_credit_id: string
          sales_request_id?: string | null
          sales_sent_at: string
          share_pct: number
          source?: string
          status: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
          void_reason?: string | null
        }
        Update: {
          base_amount?: number | null
          basis?: string
          client_name?: string | null
          collected_amount?: number
          created_at?: string
          currency?: string
          deal_title?: string | null
          earned_amount?: number
          earned_on?: string | null
          id?: string
          invoice_amount?: number | null
          invoice_number?: string | null
          issued_on?: string | null
          item_name?: string | null
          job_id?: string | null
          opening_id?: string | null
          paid_on?: string | null
          partner_name?: string | null
          pending_amount?: number
          person_email?: string | null
          person_name?: string | null
          request_number?: string | null
          role_id?: string | null
          role_key?: string
          role_label?: string
          sales_credit_id?: string
          sales_request_id?: string | null
          sales_sent_at?: string
          share_pct?: number
          source?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_earnings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_holiday_fetches: {
        Row: {
          attempts: number
          country_code: string
          done_at: string | null
          holidays: number | null
          request_id: number | null
          requested_at: string | null
          status: string
          year: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          country_code: string
          done_at?: string | null
          holidays?: number | null
          request_id?: number | null
          requested_at?: string | null
          status?: string
          year: number
        }
        Update: {
          attempts?: number
          country_code?: string
          done_at?: string | null
          holidays?: number | null
          request_id?: number | null
          requested_at?: string | null
          status?: string
          year?: number
        }
        Relationships: []
      }
      os_holidays: {
        Row: {
          archived_at: string | null
          country_code: string
          created_at: string
          created_by: string | null
          day: string
          id: string
          local_name: string | null
          name: string
          source: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          country_code: string
          created_at?: string
          created_by?: string | null
          day: string
          id?: string
          local_name?: string | null
          name: string
          source: string
          tenant_id?: string | null
        }
        Update: {
          archived_at?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          day?: string
          id?: string
          local_name?: string | null
          name?: string
          source?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_holidays_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_offboardings: {
        Row: {
          finished_at: string | null
          id: string
          reactivated_at: string | null
          reactivated_by: string | null
          started_at: string
          started_by: string
          steps: NonNullable<Json>
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          reactivated_at?: string | null
          reactivated_by?: string | null
          started_at?: string
          started_by: string
          steps?: NonNullable<Json>
          tenant_id: string
          user_id: string
        }
        Update: {
          finished_at?: string | null
          id?: string
          reactivated_at?: string | null
          reactivated_by?: string | null
          started_at?: string
          started_by?: string
          steps?: NonNullable<Json>
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_offboardings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_bank: {
        Row: {
          account_enc: string
          account_label: string
          account_last4: string
          account_type: string | null
          bank_name: string
          country_code: string
          created_at: string
          currency: string
          holder_name: string
          kind: string
          routing_number: string | null
          swift: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_enc: string
          account_label: string
          account_last4: string
          account_type?: string | null
          bank_name: string
          country_code: string
          created_at?: string
          currency: string
          holder_name: string
          kind: string
          routing_number?: string | null
          swift?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          account_enc?: string
          account_label?: string
          account_last4?: string
          account_type?: string | null
          bank_name?: string
          country_code?: string
          created_at?: string
          currency?: string
          holder_name?: string
          kind?: string
          routing_number?: string | null
          swift?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_bank_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_details: {
        Row: {
          birth_date: string | null
          city: string | null
          country_code: string | null
          created_at: string
          personal_email: string | null
          personal_phone: string | null
          region: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          city?: string | null
          country_code?: string | null
          created_at?: string
          personal_email?: string | null
          personal_phone?: string | null
          region?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          birth_date?: string | null
          city?: string | null
          country_code?: string | null
          created_at?: string
          personal_email?: string | null
          personal_phone?: string | null
          region?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_details_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_documents: {
        Row: {
          created_at: string
          file_name: string
          id: string
          kind: string
          mime_type: string | null
          name: string
          removed_at: string | null
          removed_by: string | null
          signed_on: string | null
          size_bytes: number | null
          storage_path: string
          tenant_id: string
          uploaded_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          kind?: string
          mime_type?: string | null
          name: string
          removed_at?: string | null
          removed_by?: string | null
          signed_on?: string | null
          size_bytes?: number | null
          storage_path: string
          tenant_id: string
          uploaded_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          kind?: string
          mime_type?: string | null
          name?: string
          removed_at?: string | null
          removed_by?: string | null
          signed_on?: string | null
          size_bytes?: number | null
          storage_path?: string
          tenant_id?: string
          uploaded_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_profile: {
        Row: {
          bundle_id: string | null
          created_at: string
          offboarded_at: string | null
          offboarded_by: string | null
          status: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bundle_id?: string | null
          created_at?: string
          offboarded_at?: string | null
          offboarded_by?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          bundle_id?: string | null
          created_at?: string
          offboarded_at?: string | null
          offboarded_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_profile_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "os_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_person_profile_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_rating: {
        Row: {
          created_at: string
          note: string | null
          rated_at: string | null
          rated_by: string | null
          rating: number | null
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note?: string | null
          rated_at?: string | null
          rated_by?: string | null
          rating?: number | null
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          rated_at?: string | null
          rated_by?: string | null
          rating?: number | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_rating_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_shipping: {
        Row: {
          city: string | null
          country_code: string | null
          created_at: string
          line1: string | null
          line2: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          recipient_name: string | null
          region: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country_code?: string | null
          created_at?: string
          line1?: string | null
          line2?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          recipient_name?: string | null
          region?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          city?: string | null
          country_code?: string | null
          created_at?: string
          line1?: string | null
          line2?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          recipient_name?: string | null
          region?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_shipping_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_tax_address: {
        Row: {
          city: string | null
          country_code: string | null
          created_at: string
          line1: string | null
          line2: string | null
          postal_code: string | null
          region: string | null
          same_as_shipping: boolean
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country_code?: string | null
          created_at?: string
          line1?: string | null
          line2?: string | null
          postal_code?: string | null
          region?: string | null
          same_as_shipping?: boolean
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          city?: string | null
          country_code?: string | null
          created_at?: string
          line1?: string | null
          line2?: string | null
          postal_code?: string | null
          region?: string | null
          same_as_shipping?: boolean
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_tax_address_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_person_tax_ids: {
        Row: {
          created_at: string
          last4: string | null
          removed_at: string | null
          tenant_id: string
          type_key: string
          updated_at: string
          updated_by: string | null
          user_id: string
          value_enc: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          last4?: string | null
          removed_at?: string | null
          tenant_id: string
          type_key: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
          value_enc?: string | null
        }
        Update: {
          created_at?: string
          last4?: string | null
          removed_at?: string | null
          tenant_id?: string
          type_key?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          value_enc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_person_tax_ids_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_person_tax_ids_type_key_fkey"
            columns: ["type_key"]
            isOneToOne: false
            referencedRelation: "os_tax_id_types"
            referencedColumns: ["key"]
          },
        ]
      }
      os_person_work: {
        Row: {
          created_at: string
          max_open_jobs: number | null
          segments: string[]
          specialties: string[]
          start_date: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          max_open_jobs?: number | null
          segments?: string[]
          specialties?: string[]
          start_date?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          max_open_jobs?: number | null
          segments?: string[]
          specialties?: string[]
          start_date?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_person_work_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_sync_queue: {
        Row: {
          actor_user_id: string
          app_key: string
          attempts: number
          created_at: string
          done_at: string | null
          id: string
          last_error: string | null
          outcome: string | null
          resend: boolean
          role: string | null
          sent_at: string | null
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          app_key: string
          attempts?: number
          created_at?: string
          done_at?: string | null
          id?: string
          last_error?: string | null
          outcome?: string | null
          resend?: boolean
          role?: string | null
          sent_at?: string | null
          status?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          actor_user_id?: string
          app_key?: string
          attempts?: number
          created_at?: string
          done_at?: string | null
          id?: string
          last_error?: string | null
          outcome?: string | null
          resend?: boolean
          role?: string | null
          sent_at?: string | null
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_sync_queue_app_key_fkey"
            columns: ["app_key"]
            isOneToOne: false
            referencedRelation: "os_apps"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "os_sync_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      os_tax_id_types: {
        Row: {
          check_rule: string
          country_code: string | null
          example: string
          holder: string
          key: string
          label: string
          note: string | null
          pattern: string
          position: number
        }
        ComputedFields: never
        Insert: {
          check_rule?: string
          country_code?: string | null
          example: string
          holder: string
          key: string
          label: string
          note?: string | null
          pattern: string
          position?: number
        }
        Update: {
          check_rule?: string
          country_code?: string | null
          example?: string
          holder?: string
          key?: string
          label?: string
          note?: string | null
          pattern?: string
          position?: number
        }
        Relationships: []
      }
      os_useful_links: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          position: number
          tenant_id: string
          title: string
          updated_at: string
          updated_by: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          position?: number
          tenant_id: string
          title: string
          updated_at?: string
          updated_by?: string | null
          url: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          position?: number
          tenant_id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_useful_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_tokens: {
        Row: {
          created_at: string | null
          expires_at: string
          id: string
          token: string
          used: boolean | null
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at: string
          id?: string
          token: string
          used?: boolean | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string
          id?: string
          token?: string
          used?: boolean | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      person_identities: {
        Row: {
          candidate_id: string
          created_at: string
          id: string
          kind: string
          tenant_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          created_at?: string
          id?: string
          kind: string
          tenant_id: string
          value: string
        }
        Update: {
          candidate_id?: string
          created_at?: string
          id?: string
          kind?: string
          tenant_id?: string
          value?: string
        }
        Relationships: []
      }
      platform_feature_flags: {
        Row: {
          description: string | null
          flag_name: string
          is_active: boolean
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          flag_name: string
          is_active?: boolean
          updated_at?: string | null
        }
        Update: {
          description?: string | null
          flag_name?: string
          is_active?: boolean
          updated_at?: string | null
        }
        Relationships: []
      }
      posting_field_select_options: {
        Row: {
          created_at: string
          display_order: number
          id: string
          option_label: string
          option_value: string
          posting_field_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          option_label: string
          option_value: string
          posting_field_id: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          option_label?: string
          option_value?: string
          posting_field_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posting_field_select_options_posting_field_id_fkey"
            columns: ["posting_field_id"]
            isOneToOne: false
            referencedRelation: "job_posting_application_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      posting_field_validation_rules: {
        Row: {
          created_at: string
          error_message: string
          id: string
          posting_field_id: string
          rule_type: string
          rule_value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message: string
          id?: string
          posting_field_id: string
          rule_type: string
          rule_value: string
        }
        Update: {
          created_at?: string
          error_message?: string
          id?: string
          posting_field_id?: string
          rule_type?: string
          rule_value?: string
        }
        Relationships: [
          {
            foreignKeyName: "posting_field_validation_rules_posting_field_id_fkey"
            columns: ["posting_field_id"]
            isOneToOne: false
            referencedRelation: "job_posting_application_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      posting_share_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      privacy_requests: {
        Row: {
          answer: string | null
          answered_at: string | null
          candidate_id: string | null
          created_at: string
          email: string
          id: string
          purpose: string
          sent_at: string | null
          tenant_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          candidate_id?: string | null
          created_at?: string
          email: string
          id?: string
          purpose: string
          sent_at?: string | null
          tenant_id: string
          token_hash: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          candidate_id?: string | null
          created_at?: string
          email?: string
          id?: string
          purpose?: string
          sent_at?: string | null
          tenant_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_suppressions: {
        Row: {
          created_at: string
          id: string
          kind: string
          reason: string
          tenant_id: string
          value_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          reason?: string
          tenant_id: string
          value_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          reason?: string
          tenant_id?: string
          value_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_suppressions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          first_name: string | null
          last_name: string | null
          linkedin_url: string | null
          organization_id: string | null
          phone: string | null
          timezone: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          last_name?: string | null
          linkedin_url?: string | null
          organization_id?: string | null
          phone?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          last_name?: string | null
          linkedin_url?: string | null
          organization_id?: string | null
          phone?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reference_activity: {
        Row: {
          actor: string | null
          created_at: string
          id: string
          label: string | null
          referee_id: string | null
          request_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          id?: string
          label?: string | null
          referee_id?: string | null
          request_id: string
          type: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          id?: string
          label?: string | null
          referee_id?: string | null
          request_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reference_activity_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "reference_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_referees: {
        Row: {
          answers: NonNullable<Json>
          company: string | null
          created_at: string
          declined_at: string | null
          draft_answers: NonNullable<Json>
          email: string | null
          hold_note: string | null
          id: string
          invited_at: string | null
          last_saved_at: string | null
          link_expires_at: string | null
          name: string
          on_hold: boolean
          opened_at: string | null
          period: string | null
          phone: string | null
          pii_purge_at: string | null
          relationship: string | null
          request_id: string
          source: Database["public"]["Enums"]["referee_source"]
          status: Database["public"]["Enums"]["referee_status"]
          submitted_at: string | null
          title: string | null
          token_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          company?: string | null
          created_at?: string
          declined_at?: string | null
          draft_answers?: NonNullable<Json>
          email?: string | null
          hold_note?: string | null
          id?: string
          invited_at?: string | null
          last_saved_at?: string | null
          link_expires_at?: string | null
          name: string
          on_hold?: boolean
          opened_at?: string | null
          period?: string | null
          phone?: string | null
          pii_purge_at?: string | null
          relationship?: string | null
          request_id: string
          source?: Database["public"]["Enums"]["referee_source"]
          status?: Database["public"]["Enums"]["referee_status"]
          submitted_at?: string | null
          title?: string | null
          token_hash?: string | null
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          company?: string | null
          created_at?: string
          declined_at?: string | null
          draft_answers?: NonNullable<Json>
          email?: string | null
          hold_note?: string | null
          id?: string
          invited_at?: string | null
          last_saved_at?: string | null
          link_expires_at?: string | null
          name?: string
          on_hold?: boolean
          opened_at?: string | null
          period?: string | null
          phone?: string | null
          pii_purge_at?: string | null
          relationship?: string | null
          request_id?: string
          source?: Database["public"]["Enums"]["referee_source"]
          status?: Database["public"]["Enums"]["referee_status"]
          submitted_at?: string | null
          title?: string | null
          token_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reference_referees_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "reference_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_requests: {
        Row: {
          cancelled_at: string | null
          candidate_id: string
          candidate_link_expires_at: string | null
          candidate_token_hash: string | null
          client_id: string | null
          consent_recorded_at: string | null
          created_at: string
          flagged: boolean
          flags: NonNullable<Json>
          id: string
          job_id: string | null
          min_referees_override: number | null
          requested_by: string | null
          retention_expires_at: string | null
          self_assessment: NonNullable<Json>
          share_created_by: string | null
          share_expires_at: string | null
          share_token_hash: string | null
          stage: string | null
          state: Database["public"]["Enums"]["reference_request_state"]
          template_id: string | null
          template_snapshot: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          candidate_id: string
          candidate_link_expires_at?: string | null
          candidate_token_hash?: string | null
          client_id?: string | null
          consent_recorded_at?: string | null
          created_at?: string
          flagged?: boolean
          flags?: NonNullable<Json>
          id?: string
          job_id?: string | null
          min_referees_override?: number | null
          requested_by?: string | null
          retention_expires_at?: string | null
          self_assessment?: NonNullable<Json>
          share_created_by?: string | null
          share_expires_at?: string | null
          share_token_hash?: string | null
          stage?: string | null
          state?: Database["public"]["Enums"]["reference_request_state"]
          template_id?: string | null
          template_snapshot?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          candidate_id?: string
          candidate_link_expires_at?: string | null
          candidate_token_hash?: string | null
          client_id?: string | null
          consent_recorded_at?: string | null
          created_at?: string
          flagged?: boolean
          flags?: NonNullable<Json>
          id?: string
          job_id?: string | null
          min_referees_override?: number | null
          requested_by?: string | null
          retention_expires_at?: string | null
          self_assessment?: NonNullable<Json>
          share_created_by?: string | null
          share_expires_at?: string | null
          share_token_hash?: string | null
          stage?: string | null
          state?: Database["public"]["Enums"]["reference_request_state"]
          template_id?: string | null
          template_snapshot?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reference_requests_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_requests_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_requests_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "reference_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_templates: {
        Row: {
          candidate_email: Json | null
          candidate_link_days: number
          client_id: string | null
          collect_at_stages: NonNullable<Json>
          consent_text: string | null
          created_at: string
          id: string
          is_live: boolean
          max_referees: number
          min_referees: number
          name: string
          privacy_notice_id: string | null
          questions: NonNullable<Json>
          referee_email: Json | null
          referee_fields: NonNullable<Json>
          referee_link_days: number
          relationship_rules: NonNullable<Json>
          reminders: Json | null
          retention_months: number
          scope: Database["public"]["Enums"]["reference_template_scope"]
          tenant_id: string
          times_used: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_email?: Json | null
          candidate_link_days?: number
          client_id?: string | null
          collect_at_stages?: NonNullable<Json>
          consent_text?: string | null
          created_at?: string
          id?: string
          is_live?: boolean
          max_referees?: number
          min_referees?: number
          name: string
          privacy_notice_id?: string | null
          questions?: NonNullable<Json>
          referee_email?: Json | null
          referee_fields?: NonNullable<Json>
          referee_link_days?: number
          relationship_rules?: NonNullable<Json>
          reminders?: Json | null
          retention_months?: number
          scope?: Database["public"]["Enums"]["reference_template_scope"]
          tenant_id: string
          times_used?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          candidate_email?: Json | null
          candidate_link_days?: number
          client_id?: string | null
          collect_at_stages?: NonNullable<Json>
          consent_text?: string | null
          created_at?: string
          id?: string
          is_live?: boolean
          max_referees?: number
          min_referees?: number
          name?: string
          privacy_notice_id?: string | null
          questions?: NonNullable<Json>
          referee_email?: Json | null
          referee_fields?: NonNullable<Json>
          referee_link_days?: number
          relationship_rules?: NonNullable<Json>
          reminders?: Json | null
          retention_months?: number
          scope?: Database["public"]["Enums"]["reference_template_scope"]
          tenant_id?: string
          times_used?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reference_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reference_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rejection_email_templates: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          rejection_reason_id: string | null
          source: string
          subject: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          rejection_reason_id?: string | null
          source?: string
          subject: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          rejection_reason_id?: string | null
          source?: string
          subject?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejection_email_templates_rejection_reason_id_fkey"
            columns: ["rejection_reason_id"]
            isOneToOne: false
            referencedRelation: "rejection_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rejection_email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rejection_reasons: {
        Row: {
          category: Database["public"]["Enums"]["rejection_category"]
          client_label: string | null
          created_at: string
          created_by: string | null
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          source: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: Database["public"]["Enums"]["rejection_category"]
          client_label?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["rejection_category"]
          client_label?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          source?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejection_reasons_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      req_id_counters: {
        Row: {
          last_n: number
          prefix: string
          tenant_id: string
          updated_at: string
          width: number
        }
        ComputedFields: never
        Insert: {
          last_n?: number
          prefix?: string
          tenant_id: string
          updated_at?: string
          width?: number
        }
        Update: {
          last_n?: number
          prefix?: string
          tenant_id?: string
          updated_at?: string
          width?: number
        }
        Relationships: []
      }
      saved_views: {
        Row: {
          created_at: string
          extra_state: Json | null
          filters: NonNullable<Json>
          id: string
          is_default: boolean
          name: string
          page_context: string
          sort_state: Json | null
          tenant_id: string
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extra_state?: Json | null
          filters?: NonNullable<Json>
          id?: string
          is_default?: boolean
          name: string
          page_context: string
          sort_state?: Json | null
          tenant_id: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          created_at?: string
          extra_state?: Json | null
          filters?: NonNullable<Json>
          id?: string
          is_default?: boolean
          name?: string
          page_context?: string
          sort_state?: Json | null
          tenant_id?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_views_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_booking_attendees: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_booking_attendees_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "scheduled_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_bookings: {
        Row: {
          booked_by: string | null
          booking_config_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          candidate_confirmation_status: string | null
          candidate_confirmed_at: string | null
          candidate_email: string
          candidate_google_event_id: string | null
          candidate_id: string | null
          candidate_name: string
          candidate_phone: string | null
          candidate_timezone: string
          created_at: string | null
          draft_scorecard_id: string | null
          duration_minutes: number | null
          event_title: string | null
          event_type_id: string | null
          google_calendar_cancelled: boolean | null
          google_event_id: string | null
          google_meet_link: string | null
          guest_emails: string[] | null
          ics_uid: string | null
          id: string
          interviewer_confirmation_status: string | null
          interviewer_confirmed_at: string | null
          interviewer_id: string
          job_candidate_association_id: string | null
          job_hiring_stage_id: string | null
          job_id: string | null
          last_synced_at: string | null
          meeting_location: string | null
          meeting_type: string | null
          notes: string | null
          organization_id: string | null
          rescheduled_at: string | null
          scheduled_end: string
          scheduled_start: string
          status: string
          sync_errors: Json | null
          sync_source: string | null
          tenant_id: string | null
          transcript_ingest_code: string | null
          transcript_ingest_email: string | null
          transcript_metadata: Json | null
          transcript_notified_at: string | null
          transcript_raw: string | null
          transcript_received_at: string | null
          transcript_source_message_id: string | null
          transcript_summary: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          booked_by?: string | null
          booking_config_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          candidate_confirmation_status?: string | null
          candidate_confirmed_at?: string | null
          candidate_email: string
          candidate_google_event_id?: string | null
          candidate_id?: string | null
          candidate_name: string
          candidate_phone?: string | null
          candidate_timezone: string
          created_at?: string | null
          draft_scorecard_id?: string | null
          duration_minutes?: number | null
          event_title?: string | null
          event_type_id?: string | null
          google_calendar_cancelled?: boolean | null
          google_event_id?: string | null
          google_meet_link?: string | null
          guest_emails?: string[] | null
          ics_uid?: string | null
          id?: string
          interviewer_confirmation_status?: string | null
          interviewer_confirmed_at?: string | null
          interviewer_id: string
          job_candidate_association_id?: string | null
          job_hiring_stage_id?: string | null
          job_id?: string | null
          last_synced_at?: string | null
          meeting_location?: string | null
          meeting_type?: string | null
          notes?: string | null
          organization_id?: string | null
          rescheduled_at?: string | null
          scheduled_end: string
          scheduled_start: string
          status?: string
          sync_errors?: Json | null
          sync_source?: string | null
          tenant_id?: string | null
          transcript_ingest_code?: string | null
          transcript_ingest_email?: string | null
          transcript_metadata?: Json | null
          transcript_notified_at?: string | null
          transcript_raw?: string | null
          transcript_received_at?: string | null
          transcript_source_message_id?: string | null
          transcript_summary?: string | null
          updated_at?: string | null
        }
        Update: {
          booked_by?: string | null
          booking_config_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          candidate_confirmation_status?: string | null
          candidate_confirmed_at?: string | null
          candidate_email?: string
          candidate_google_event_id?: string | null
          candidate_id?: string | null
          candidate_name?: string
          candidate_phone?: string | null
          candidate_timezone?: string
          created_at?: string | null
          draft_scorecard_id?: string | null
          duration_minutes?: number | null
          event_title?: string | null
          event_type_id?: string | null
          google_calendar_cancelled?: boolean | null
          google_event_id?: string | null
          google_meet_link?: string | null
          guest_emails?: string[] | null
          ics_uid?: string | null
          id?: string
          interviewer_confirmation_status?: string | null
          interviewer_confirmed_at?: string | null
          interviewer_id?: string
          job_candidate_association_id?: string | null
          job_hiring_stage_id?: string | null
          job_id?: string | null
          last_synced_at?: string | null
          meeting_location?: string | null
          meeting_type?: string | null
          notes?: string | null
          organization_id?: string | null
          rescheduled_at?: string | null
          scheduled_end?: string
          scheduled_start?: string
          status?: string
          sync_errors?: Json | null
          sync_source?: string | null
          tenant_id?: string | null
          transcript_ingest_code?: string | null
          transcript_ingest_email?: string | null
          transcript_metadata?: Json | null
          transcript_notified_at?: string | null
          transcript_raw?: string | null
          transcript_received_at?: string | null
          transcript_source_message_id?: string | null
          transcript_summary?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_bookings_booking_config_id_fkey"
            columns: ["booking_config_id"]
            isOneToOne: false
            referencedRelation: "booking_configurations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_draft_scorecard_id_fkey"
            columns: ["draft_scorecard_id"]
            isOneToOne: false
            referencedRelation: "job_stage_scorecards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_job_candidate_association_id_fkey"
            columns: ["job_candidate_association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_job_hiring_stage_id_fkey"
            columns: ["job_hiring_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_bookings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_emails: {
        Row: {
          association_id: string | null
          body_html: string
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          candidate_id: string | null
          created_at: string | null
          created_by: string | null
          email_type: string
          error_message: string | null
          from_email: string
          id: string
          jhs_id: string | null
          job_id: string | null
          organization_id: string | null
          rejection_reason_id: string | null
          scheduled_for: string
          sent_at: string | null
          status: string
          subject: string
          tenant_id: string
          to_emails: string[]
          updated_at: string | null
          scheduled_email_activity_sync: undefined | null
        }
        ComputedFields: "scheduled_email_activity_sync"
        Insert: {
          association_id?: string | null
          body_html: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          candidate_id?: string | null
          created_at?: string | null
          created_by?: string | null
          email_type?: string
          error_message?: string | null
          from_email: string
          id?: string
          jhs_id?: string | null
          job_id?: string | null
          organization_id?: string | null
          rejection_reason_id?: string | null
          scheduled_for: string
          sent_at?: string | null
          status?: string
          subject: string
          tenant_id: string
          to_emails: string[]
          updated_at?: string | null
        }
        Update: {
          association_id?: string | null
          body_html?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          candidate_id?: string | null
          created_at?: string | null
          created_by?: string | null
          email_type?: string
          error_message?: string | null
          from_email?: string
          id?: string
          jhs_id?: string | null
          job_id?: string | null
          organization_id?: string | null
          rejection_reason_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          subject?: string
          tenant_id?: string
          to_emails?: string[]
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_emails_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_jhs_id_fkey"
            columns: ["jhs_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_rejection_reason_id_fkey"
            columns: ["rejection_reason_id"]
            isOneToOne: false
            referencedRelation: "rejection_reasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      scorecard_interview_questions: {
        Row: {
          answer_type: Database["public"]["Enums"]["interview_answer_type"]
          created_at: string
          display_order: number
          id: string
          is_required: boolean
          notes_for_interviewer: string | null
          question_text: string
          retired_at: string | null
          salary_config: Json | null
          scorecard_template_id: string
          select_options: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_type: Database["public"]["Enums"]["interview_answer_type"]
          created_at?: string
          display_order: number
          id?: string
          is_required?: boolean
          notes_for_interviewer?: string | null
          question_text: string
          retired_at?: string | null
          salary_config?: Json | null
          scorecard_template_id: string
          select_options?: Json | null
          updated_at?: string
        }
        Update: {
          answer_type?: Database["public"]["Enums"]["interview_answer_type"]
          created_at?: string
          display_order?: number
          id?: string
          is_required?: boolean
          notes_for_interviewer?: string | null
          question_text?: string
          retired_at?: string | null
          salary_config?: Json | null
          scorecard_template_id?: string
          select_options?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scorecard_interview_questions_scorecard_template_id_fkey"
            columns: ["scorecard_template_id"]
            isOneToOne: false
            referencedRelation: "stage_scorecard_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      scorecard_question_responses: {
        Row: {
          answer_options: Json | null
          answer_text: string | null
          created_at: string
          id: string
          question_id: string
          scorecard_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_options?: Json | null
          answer_text?: string | null
          created_at?: string
          id?: string
          question_id: string
          scorecard_id: string
          updated_at?: string
        }
        Update: {
          answer_options?: Json | null
          answer_text?: string | null
          created_at?: string
          id?: string
          question_id?: string
          scorecard_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scorecard_question_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "scorecard_interview_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scorecard_question_responses_scorecard_id_fkey"
            columns: ["scorecard_id"]
            isOneToOne: false
            referencedRelation: "job_stage_scorecards"
            referencedColumns: ["id"]
          },
        ]
      }
      scorecard_reminder_sends: {
        Row: {
          association_id: string
          created_at: string
          id: string
          interviewer_user_id: string
          job_hiring_stage_id: string
          last_sent_at: string
          sent_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          association_id: string
          created_at?: string
          id?: string
          interviewer_user_id: string
          job_hiring_stage_id: string
          last_sent_at?: string
          sent_count?: number
          updated_at?: string
        }
        Update: {
          association_id?: string
          created_at?: string
          id?: string
          interviewer_user_id?: string
          job_hiring_stage_id?: string
          last_sent_at?: string
          sent_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      sign_documents: {
        Row: {
          created_at: string
          created_by: string | null
          envelope_id: string | null
          id: string
          name: string
          page_count: number
          page_sizes: NonNullable<Json>
          position: number
          removed_at: string | null
          sha256: string | null
          size_bytes: number
          storage_path: string
          template_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          envelope_id?: string | null
          id?: string
          name: string
          page_count: number
          page_sizes?: NonNullable<Json>
          position?: number
          removed_at?: string | null
          sha256?: string | null
          size_bytes: number
          storage_path: string
          template_id?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          envelope_id?: string | null
          id?: string
          name?: string
          page_count?: number
          page_sizes?: NonNullable<Json>
          position?: number
          removed_at?: string | null
          sha256?: string | null
          size_bytes?: number
          storage_path?: string
          template_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sign_documents_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "sign_envelopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_documents_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "sign_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_envelopes: {
        Row: {
          ats_candidate_id: string | null
          ats_job_id: string | null
          body: string
          certificate_path: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          data_snapshot: Json | null
          declined_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          delivered_at: string | null
          dispatch_at: string | null
          expires_at: string | null
          expiry_days: number
          id: string
          kind: Database["public"]["Enums"]["sign_kind"]
          last_reminded_at: string | null
          nom151_path: string | null
          offer_fingerprint: string | null
          offer_id: string | null
          ordered: boolean
          origin: string
          out_of_date: boolean
          public_id: string
          reminder_days: number
          require_code: boolean
          sales_company_id: string | null
          sales_org_id: string | null
          scheduled_at: string | null
          seal_attempts: number
          seal_claimed_at: string | null
          seal_error: string | null
          sealed_path: string | null
          sealed_sha256: string | null
          sender_email: string
          sender_name: string
          sender_sales_user_id: string | null
          sender_user_id: string | null
          sent_at: string | null
          source_id: string
          source_label: string | null
          source_sub: string | null
          source_type: Database["public"]["Enums"]["sign_source"]
          status: Database["public"]["Enums"]["sign_status"]
          subject: string
          template_id: string
          tenant_id: string
          title: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          ats_candidate_id?: string | null
          ats_job_id?: string | null
          body?: string
          certificate_path?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          data_snapshot?: Json | null
          declined_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          delivered_at?: string | null
          dispatch_at?: string | null
          expires_at?: string | null
          expiry_days?: number
          id?: string
          kind: Database["public"]["Enums"]["sign_kind"]
          last_reminded_at?: string | null
          nom151_path?: string | null
          offer_fingerprint?: string | null
          offer_id?: string | null
          ordered?: boolean
          origin: string
          out_of_date?: boolean
          public_id?: string
          reminder_days?: number
          require_code?: boolean
          sales_company_id?: string | null
          sales_org_id?: string | null
          scheduled_at?: string | null
          seal_attempts?: number
          seal_claimed_at?: string | null
          seal_error?: string | null
          sealed_path?: string | null
          sealed_sha256?: string | null
          sender_email: string
          sender_name: string
          sender_sales_user_id?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          source_id: string
          source_label?: string | null
          source_sub?: string | null
          source_type: Database["public"]["Enums"]["sign_source"]
          status?: Database["public"]["Enums"]["sign_status"]
          subject?: string
          template_id: string
          tenant_id: string
          title: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          ats_candidate_id?: string | null
          ats_job_id?: string | null
          body?: string
          certificate_path?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          data_snapshot?: Json | null
          declined_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          delivered_at?: string | null
          dispatch_at?: string | null
          expires_at?: string | null
          expiry_days?: number
          id?: string
          kind?: Database["public"]["Enums"]["sign_kind"]
          last_reminded_at?: string | null
          nom151_path?: string | null
          offer_fingerprint?: string | null
          offer_id?: string | null
          ordered?: boolean
          origin?: string
          out_of_date?: boolean
          public_id?: string
          reminder_days?: number
          require_code?: boolean
          sales_company_id?: string | null
          sales_org_id?: string | null
          scheduled_at?: string | null
          seal_attempts?: number
          seal_claimed_at?: string | null
          seal_error?: string | null
          sealed_path?: string | null
          sealed_sha256?: string | null
          sender_email?: string
          sender_name?: string
          sender_sales_user_id?: string | null
          sender_user_id?: string | null
          sent_at?: string | null
          source_id?: string
          source_label?: string | null
          source_sub?: string | null
          source_type?: Database["public"]["Enums"]["sign_source"]
          status?: Database["public"]["Enums"]["sign_status"]
          subject?: string
          template_id?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sign_envelopes_ats_candidate_id_fkey"
            columns: ["ats_candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_envelopes_ats_job_id_fkey"
            columns: ["ats_job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_envelopes_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offer_letters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_envelopes_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "sign_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_envelopes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_events: {
        Row: {
          actor_email: string | null
          actor_name: string | null
          actor_user_id: string | null
          created_at: string
          detail: NonNullable<Json>
          envelope_id: string
          id: number
          ip: unknown
          key: boolean
          kind: string
          label: string
          recipient_id: string | null
          tenant_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          envelope_id: string
          id?: never
          ip?: unknown
          key?: boolean
          kind: string
          label: string
          recipient_id?: string | null
          tenant_id: string
          user_agent?: string | null
        }
        Update: {
          actor_email?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          envelope_id?: string
          id?: never
          ip?: unknown
          key?: boolean
          kind?: string
          label?: string
          recipient_id?: string | null
          tenant_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sign_events_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "sign_envelopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_events_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "sign_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_fields: {
        Row: {
          created_at: string
          data_format: string | null
          data_key: string | null
          data_style: string | null
          envelope_id: string | null
          filled_at: string | null
          font_size: number | null
          h: number
          id: string
          label: string | null
          page: number
          recipient_id: string | null
          removed_at: string | null
          required: boolean
          template_id: string | null
          tenant_id: string
          type: string
          updated_at: string
          value: string | null
          w: number
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_format?: string | null
          data_key?: string | null
          data_style?: string | null
          envelope_id?: string | null
          filled_at?: string | null
          font_size?: number | null
          h: number
          id?: string
          label?: string | null
          page: number
          recipient_id?: string | null
          removed_at?: string | null
          required?: boolean
          template_id?: string | null
          tenant_id: string
          type: string
          updated_at?: string
          value?: string | null
          w: number
          x: number
          y: number
        }
        Update: {
          created_at?: string
          data_format?: string | null
          data_key?: string | null
          data_style?: string | null
          envelope_id?: string | null
          filled_at?: string | null
          font_size?: number | null
          h?: number
          id?: string
          label?: string | null
          page?: number
          recipient_id?: string | null
          removed_at?: string | null
          required?: boolean
          template_id?: string | null
          tenant_id?: string
          type?: string
          updated_at?: string
          value?: string | null
          w?: number
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "sign_fields_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "sign_envelopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_fields_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "sign_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_fields_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "sign_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_fields_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_notification_prefs: {
        Row: {
          by_email: boolean
          email: string
          event: string
          in_app: boolean
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          by_email: boolean
          email: string
          event: string
          in_app: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          by_email?: boolean
          email?: string
          event?: string
          in_app?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sign_notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_recipient_secrets: {
        Row: {
          code_attempts: number
          code_expires_at: string | null
          code_hash: string | null
          code_sent_at: string | null
          recipient_id: string
          session_expires_at: string | null
          session_hash: string | null
          token_expires_at: string | null
          token_hash: string | null
          token_hash_prev: string | null
          token_issued_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          code_sent_at?: string | null
          recipient_id: string
          session_expires_at?: string | null
          session_hash?: string | null
          token_expires_at?: string | null
          token_hash?: string | null
          token_hash_prev?: string | null
          token_issued_at?: string | null
          updated_at?: string
        }
        Update: {
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          code_sent_at?: string | null
          recipient_id?: string
          session_expires_at?: string | null
          session_hash?: string | null
          token_expires_at?: string | null
          token_hash?: string | null
          token_hash_prev?: string | null
          token_issued_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sign_recipient_secrets_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: true
            referencedRelation: "sign_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_recipients: {
        Row: {
          approved_at: string | null
          color: string
          consent_at: string | null
          created_at: string
          decline_reason: string | null
          declined_at: string | null
          email: string | null
          envelope_id: string | null
          fill_from: string | null
          fixed: boolean
          id: string
          label: string | null
          name: string | null
          position: number
          removed_at: string | null
          role: Database["public"]["Enums"]["sign_recipient_role"]
          signed_at: string | null
          signed_ip: unknown
          signed_user_agent: string | null
          status: Database["public"]["Enums"]["sign_recipient_status"]
          template_id: string | null
          template_role_id: string | null
          tenant_id: string
          updated_at: string
          user_id: string | null
          verified_at: string | null
          verified_by: string | null
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          color: string
          consent_at?: string | null
          created_at?: string
          decline_reason?: string | null
          declined_at?: string | null
          email?: string | null
          envelope_id?: string | null
          fill_from?: string | null
          fixed?: boolean
          id?: string
          label?: string | null
          name?: string | null
          position: number
          removed_at?: string | null
          role?: Database["public"]["Enums"]["sign_recipient_role"]
          signed_at?: string | null
          signed_ip?: unknown
          signed_user_agent?: string | null
          status?: Database["public"]["Enums"]["sign_recipient_status"]
          template_id?: string | null
          template_role_id?: string | null
          tenant_id: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
          viewed_at?: string | null
        }
        Update: {
          approved_at?: string | null
          color?: string
          consent_at?: string | null
          created_at?: string
          decline_reason?: string | null
          declined_at?: string | null
          email?: string | null
          envelope_id?: string | null
          fill_from?: string | null
          fixed?: boolean
          id?: string
          label?: string | null
          name?: string | null
          position?: number
          removed_at?: string | null
          role?: Database["public"]["Enums"]["sign_recipient_role"]
          signed_at?: string | null
          signed_ip?: unknown
          signed_user_agent?: string | null
          status?: Database["public"]["Enums"]["sign_recipient_status"]
          template_id?: string | null
          template_role_id?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
          verified_by?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sign_recipients_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "sign_envelopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_recipients_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "sign_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_recipients_template_role_id_fkey"
            columns: ["template_role_id"]
            isOneToOne: false
            referencedRelation: "sign_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_recipients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_signatures: {
        Row: {
          adopted_at: string
          font: string | null
          full_name: string
          image_path: string | null
          initials: string
          initials_image_path: string | null
          kind: string
          recipient_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          adopted_at?: string
          font?: string | null
          full_name: string
          image_path?: string | null
          initials: string
          initials_image_path?: string | null
          kind: string
          recipient_id: string
          tenant_id: string
        }
        Update: {
          adopted_at?: string
          font?: string | null
          full_name?: string
          image_path?: string | null
          initials?: string
          initials_image_path?: string | null
          kind?: string
          recipient_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sign_signatures_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: true
            referencedRelation: "sign_recipients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_signatures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_templates: {
        Row: {
          app: string
          archived_at: string | null
          body: string
          created_at: string
          created_by: string | null
          description: string | null
          expiry_days: number
          id: string
          kind: Database["public"]["Enums"]["sign_kind"]
          name: string
          offer_fields_not_needed: string[]
          offer_form_id: string | null
          ordered: boolean
          reminder_days: number
          require_code: boolean
          single_use: boolean
          subject: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          app?: string
          archived_at?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expiry_days?: number
          id?: string
          kind: Database["public"]["Enums"]["sign_kind"]
          name: string
          offer_fields_not_needed?: string[]
          offer_form_id?: string | null
          ordered?: boolean
          reminder_days?: number
          require_code?: boolean
          single_use?: boolean
          subject?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          uses?: number
        }
        Update: {
          app?: string
          archived_at?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expiry_days?: number
          id?: string
          kind?: Database["public"]["Enums"]["sign_kind"]
          name?: string
          offer_fields_not_needed?: string[]
          offer_form_id?: string | null
          ordered?: boolean
          reminder_days?: number
          require_code?: boolean
          single_use?: boolean
          subject?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "sign_templates_offer_form_id_fkey"
            columns: ["offer_form_id"]
            isOneToOne: false
            referencedRelation: "offer_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_written_docs: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          envelope_id: string | null
          id: string
          name: string
          position: number
          removed_at: string | null
          render_attempts: number
          render_error: string | null
          rendered_document_id: string | null
          template_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          envelope_id?: string | null
          id?: string
          name: string
          position?: number
          removed_at?: string | null
          render_attempts?: number
          render_error?: string | null
          rendered_document_id?: string | null
          template_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          envelope_id?: string | null
          id?: string
          name?: string
          position?: number
          removed_at?: string | null
          render_attempts?: number
          render_error?: string | null
          rendered_document_id?: string | null
          template_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sign_written_docs_envelope_id_fkey"
            columns: ["envelope_id"]
            isOneToOne: false
            referencedRelation: "sign_envelopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_written_docs_rendered_document_id_fkey"
            columns: ["rendered_document_id"]
            isOneToOne: false
            referencedRelation: "sign_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_written_docs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "sign_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sign_written_docs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      slack_automations: {
        Row: {
          created_at: string
          created_by: string | null
          destinations: NonNullable<Json>
          event: string
          filters: NonNullable<Json>
          id: string
          is_active: boolean
          job_id: string | null
          last_error: string | null
          last_error_at: string | null
          last_sent_at: string | null
          message: string
          name: string | null
          preset: string | null
          removed_at: string | null
          removed_by: string | null
          sent_now_at: string | null
          sent_now_by: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          destinations: NonNullable<Json>
          event: string
          filters?: NonNullable<Json>
          id?: string
          is_active?: boolean
          job_id?: string | null
          last_error?: string | null
          last_error_at?: string | null
          last_sent_at?: string | null
          message: string
          name?: string | null
          preset?: string | null
          removed_at?: string | null
          removed_by?: string | null
          sent_now_at?: string | null
          sent_now_by?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          destinations?: NonNullable<Json>
          event?: string
          filters?: NonNullable<Json>
          id?: string
          is_active?: boolean
          job_id?: string | null
          last_error?: string | null
          last_error_at?: string | null
          last_sent_at?: string | null
          message?: string
          name?: string | null
          preset?: string | null
          removed_at?: string | null
          removed_by?: string | null
          sent_now_at?: string | null
          sent_now_by?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "slack_automations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slack_automations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      slack_connections: {
        Row: {
          app_id: string | null
          bot_user_id: string
          connected_at: string
          connected_by: string | null
          id: string
          removed_at: string | null
          removed_by: string | null
          scopes: string[]
          status: string
          status_detail: string | null
          team_domain: string | null
          team_icon: string | null
          team_id: string
          team_name: string
          tenant_id: string
          token_enc: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string | null
          bot_user_id: string
          connected_at?: string
          connected_by?: string | null
          id?: string
          removed_at?: string | null
          removed_by?: string | null
          scopes?: string[]
          status?: string
          status_detail?: string | null
          team_domain?: string | null
          team_icon?: string | null
          team_id: string
          team_name: string
          tenant_id: string
          token_enc: string
        }
        Update: {
          app_id?: string | null
          bot_user_id?: string
          connected_at?: string
          connected_by?: string | null
          id?: string
          removed_at?: string | null
          removed_by?: string | null
          scopes?: string[]
          status?: string
          status_detail?: string | null
          team_domain?: string | null
          team_icon?: string | null
          team_id?: string
          team_name?: string
          tenant_id?: string
          token_enc?: string
        }
        Relationships: [
          {
            foreignKeyName: "slack_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      slack_deliveries: {
        Row: {
          attempts: number
          automation_id: string
          claimed_at: string | null
          context: NonNullable<Json>
          created_at: string
          error: string | null
          event: string
          event_key: string
          id: string
          next_attempt_at: string
          results: Json | null
          sent_at: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          automation_id: string
          claimed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          error?: string | null
          event: string
          event_key: string
          id?: string
          next_attempt_at?: string
          results?: Json | null
          sent_at?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          automation_id?: string
          claimed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          error?: string | null
          event?: string
          event_key?: string
          id?: string
          next_attempt_at?: string
          results?: Json | null
          sent_at?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "slack_deliveries_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "slack_automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slack_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_checks: {
        Row: {
          candidate_id: string | null
          checks: NonNullable<Json>
          created_at: string
          facts: NonNullable<Json>
          id: string
          job_id: string | null
          linkedin_url: string | null
          name: string | null
          overridden_at: string | null
          overridden_by: string | null
          override: boolean
          person_key: string
          run_id: string
          tenant_id: string
          user_id: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          candidate_id?: string | null
          checks?: NonNullable<Json>
          created_at?: string
          facts?: NonNullable<Json>
          id?: string
          job_id?: string | null
          linkedin_url?: string | null
          name?: string | null
          overridden_at?: string | null
          overridden_by?: string | null
          override?: boolean
          person_key: string
          run_id: string
          tenant_id: string
          user_id: string
          verdict: string
        }
        Update: {
          candidate_id?: string | null
          checks?: NonNullable<Json>
          created_at?: string
          facts?: NonNullable<Json>
          id?: string
          job_id?: string | null
          linkedin_url?: string | null
          name?: string | null
          overridden_at?: string | null
          overridden_by?: string | null
          override?: boolean
          person_key?: string
          run_id?: string
          tenant_id?: string
          user_id?: string
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_checks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_credits_usage: {
        Row: {
          billing_cycle_start: string
          collect_credits_limit: number
          collect_credits_used: number
          created_at: string | null
          id: string
          last_collect_at: string | null
          last_search_at: string | null
          search_credits_limit: number
          search_credits_used: number
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          billing_cycle_start: string
          collect_credits_limit?: number
          collect_credits_used?: number
          created_at?: string | null
          id?: string
          last_collect_at?: string | null
          last_search_at?: string | null
          search_credits_limit?: number
          search_credits_used?: number
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          billing_cycle_start?: string
          collect_credits_limit?: number
          collect_credits_used?: number
          created_at?: string | null
          id?: string
          last_collect_at?: string | null
          last_search_at?: string | null
          search_credits_limit?: number
          search_credits_used?: number
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_credits_usage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_criteria: {
        Row: {
          active: boolean
          body: string
          created_at: string
          created_by: string | null
          id: string
          job_id: string | null
          level: string
          origin: string
          position: number
          removed_at: string | null
          removed_by: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          level?: string
          origin?: string
          position?: number
          removed_at?: string | null
          removed_by?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          job_id?: string | null
          level?: string
          origin?: string
          position?: number
          removed_at?: string | null
          removed_by?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_criteria_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_criteria_job_skips: {
        Row: {
          criterion_id: string
          job_id: string
          skipped: boolean
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          criterion_id: string
          job_id: string
          skipped?: boolean
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          criterion_id?: string
          job_id?: string
          skipped?: boolean
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_criteria_job_skips_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "sourcing_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sourcing_criteria_job_skips_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_preview_candidates: {
        Row: {
          apollo_id: string | null
          archived_at: string | null
          certifications: Json | null
          collected_at: string | null
          company_industry: string | null
          company_url: string | null
          company_website: string | null
          connections_count: number | null
          country: string | null
          created_at: string | null
          current_company: string | null
          current_title: string | null
          education: Json | null
          emails: Json | null
          experience: Json | null
          experience_count: number | null
          experience_location: string | null
          first_name: string | null
          follower_count: number | null
          full_name: string
          github_url: string | null
          has_email: boolean | null
          has_location: boolean | null
          has_phone: boolean | null
          headline: string | null
          id: string
          industry: string | null
          job_title_levels: Json | null
          last_name_obfuscated: string | null
          linkedin_url: string | null
          location: string | null
          location_city: string | null
          location_country: string | null
          location_state: string | null
          match_score: number | null
          pdl_id: string | null
          phones: Json | null
          profile_url: string | null
          skills: Json | null
          source: string
          sourcing_project_id: string
          status: string
          summary: string | null
          twitter_url: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          apollo_id?: string | null
          archived_at?: string | null
          certifications?: Json | null
          collected_at?: string | null
          company_industry?: string | null
          company_url?: string | null
          company_website?: string | null
          connections_count?: number | null
          country?: string | null
          created_at?: string | null
          current_company?: string | null
          current_title?: string | null
          education?: Json | null
          emails?: Json | null
          experience?: Json | null
          experience_count?: number | null
          experience_location?: string | null
          first_name?: string | null
          follower_count?: number | null
          full_name: string
          github_url?: string | null
          has_email?: boolean | null
          has_location?: boolean | null
          has_phone?: boolean | null
          headline?: string | null
          id?: string
          industry?: string | null
          job_title_levels?: Json | null
          last_name_obfuscated?: string | null
          linkedin_url?: string | null
          location?: string | null
          location_city?: string | null
          location_country?: string | null
          location_state?: string | null
          match_score?: number | null
          pdl_id?: string | null
          phones?: Json | null
          profile_url?: string | null
          skills?: Json | null
          source?: string
          sourcing_project_id: string
          status?: string
          summary?: string | null
          twitter_url?: string | null
          website_url?: string | null
        }
        Update: {
          apollo_id?: string | null
          archived_at?: string | null
          certifications?: Json | null
          collected_at?: string | null
          company_industry?: string | null
          company_url?: string | null
          company_website?: string | null
          connections_count?: number | null
          country?: string | null
          created_at?: string | null
          current_company?: string | null
          current_title?: string | null
          education?: Json | null
          emails?: Json | null
          experience?: Json | null
          experience_count?: number | null
          experience_location?: string | null
          first_name?: string | null
          follower_count?: number | null
          full_name?: string
          github_url?: string | null
          has_email?: boolean | null
          has_location?: boolean | null
          has_phone?: boolean | null
          headline?: string | null
          id?: string
          industry?: string | null
          job_title_levels?: Json | null
          last_name_obfuscated?: string | null
          linkedin_url?: string | null
          location?: string | null
          location_city?: string | null
          location_country?: string | null
          location_state?: string | null
          match_score?: number | null
          pdl_id?: string | null
          phones?: Json | null
          profile_url?: string | null
          skills?: Json | null
          source?: string
          sourcing_project_id?: string
          status?: string
          summary?: string | null
          twitter_url?: string | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_preview_candidates_sourcing_project_id_fkey"
            columns: ["sourcing_project_id"]
            isOneToOne: false
            referencedRelation: "sourcing_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_project_candidates: {
        Row: {
          added_by_pool: boolean
          ai_fit_at: string | null
          ai_fit_basis: string | null
          ai_fit_gaps: string[]
          ai_fit_score: number | null
          ai_fit_strengths: string[]
          ai_fit_summary: string | null
          apollo_id: string | null
          candidate_id: string | null
          collected_at: string | null
          collected_by: string | null
          created_at: string
          id: string
          notes: string | null
          snapshot: NonNullable<Json>
          sourcing_project_id: string
          status: string
          status_changed_at: string | null
          status_changed_by: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_by_pool?: boolean
          ai_fit_at?: string | null
          ai_fit_basis?: string | null
          ai_fit_gaps?: string[]
          ai_fit_score?: number | null
          ai_fit_strengths?: string[]
          ai_fit_summary?: string | null
          apollo_id?: string | null
          candidate_id?: string | null
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          snapshot?: NonNullable<Json>
          sourcing_project_id: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          added_by_pool?: boolean
          ai_fit_at?: string | null
          ai_fit_basis?: string | null
          ai_fit_gaps?: string[]
          ai_fit_score?: number | null
          ai_fit_strengths?: string[]
          ai_fit_summary?: string | null
          apollo_id?: string | null
          candidate_id?: string | null
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          snapshot?: NonNullable<Json>
          sourcing_project_id?: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      sourcing_project_collaborators: {
        Row: {
          added_by: string
          created_at: string
          id: string
          sourcing_project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by: string
          created_at?: string
          id?: string
          sourcing_project_id: string
          user_id: string
        }
        Update: {
          added_by?: string
          created_at?: string
          id?: string
          sourcing_project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_project_collaborators_sourcing_project_id_fkey"
            columns: ["sourcing_project_id"]
            isOneToOne: false
            referencedRelation: "sourcing_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      sourcing_projects: {
        Row: {
          created_at: string | null
          created_by: string
          description: string | null
          enabled_sources: NonNullable<Json>
          id: string
          is_public: boolean | null
          job_id: string | null
          job_spec_data: Json | null
          last_search_at: string | null
          name: string
          organization_id: string
          pdl_cache_expires_at: string | null
          pool_enabled: boolean
          search_criteria: NonNullable<Json>
          send_careers_link: boolean
          sourcing_cache_expires_at: string | null
          sourcing_candidate_count: number | null
          status: string
          total_candidates: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by: string
          description?: string | null
          enabled_sources?: NonNullable<Json>
          id?: string
          is_public?: boolean | null
          job_id?: string | null
          job_spec_data?: Json | null
          last_search_at?: string | null
          name: string
          organization_id: string
          pdl_cache_expires_at?: string | null
          pool_enabled?: boolean
          search_criteria?: NonNullable<Json>
          send_careers_link?: boolean
          sourcing_cache_expires_at?: string | null
          sourcing_candidate_count?: number | null
          status?: string
          total_candidates?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          description?: string | null
          enabled_sources?: NonNullable<Json>
          id?: string
          is_public?: boolean | null
          job_id?: string | null
          job_spec_data?: Json | null
          last_search_at?: string | null
          name?: string
          organization_id?: string
          pdl_cache_expires_at?: string | null
          pool_enabled?: boolean
          search_criteria?: NonNullable<Json>
          send_careers_link?: boolean
          sourcing_cache_expires_at?: string | null
          sourcing_candidate_count?: number | null
          status?: string
          total_candidates?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sourcing_projects_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sourcing_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_automation_emails: {
        Row: {
          body: string
          created_at: string
          custom_recipients: string[] | null
          delay_unit: Database["public"]["Enums"]["delay_unit"] | null
          delay_value: number | null
          email_template_id: string | null
          from_email: string
          id: string
          is_recurring: boolean
          max_occurrences: number | null
          recurrence_interval_unit:
            | Database["public"]["Enums"]["delay_unit"]
            | null
          recurrence_interval_value: number | null
          send_to: Database["public"]["Enums"]["email_send_to"]
          sequence_order: number
          stage_automation_id: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          custom_recipients?: string[] | null
          delay_unit?: Database["public"]["Enums"]["delay_unit"] | null
          delay_value?: number | null
          email_template_id?: string | null
          from_email: string
          id?: string
          is_recurring?: boolean
          max_occurrences?: number | null
          recurrence_interval_unit?:
            | Database["public"]["Enums"]["delay_unit"]
            | null
          recurrence_interval_value?: number | null
          send_to: Database["public"]["Enums"]["email_send_to"]
          sequence_order?: number
          stage_automation_id: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          custom_recipients?: string[] | null
          delay_unit?: Database["public"]["Enums"]["delay_unit"] | null
          delay_value?: number | null
          email_template_id?: string | null
          from_email?: string
          id?: string
          is_recurring?: boolean
          max_occurrences?: number | null
          recurrence_interval_unit?:
            | Database["public"]["Enums"]["delay_unit"]
            | null
          recurrence_interval_value?: number | null
          send_to?: Database["public"]["Enums"]["email_send_to"]
          sequence_order?: number
          stage_automation_id?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_automation_emails_email_template_id_fkey"
            columns: ["email_template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_automation_emails_stage_automation_id_fkey"
            columns: ["stage_automation_id"]
            isOneToOne: false
            referencedRelation: "stage_automations"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_automation_runs: {
        Row: {
          association_id: string | null
          automation_id: string
          candidate_id: string
          created_at: string
          executed_at: string | null
          id: string
          reason: string | null
          scheduled_for: string | null
          status: string
          step: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          association_id?: string | null
          automation_id: string
          candidate_id: string
          created_at?: string
          executed_at?: string | null
          id?: string
          reason?: string | null
          scheduled_for?: string | null
          status: string
          step?: number
          updated_at?: string
        }
        Update: {
          association_id?: string | null
          automation_id?: string
          candidate_id?: string
          created_at?: string
          executed_at?: string | null
          id?: string
          reason?: string | null
          scheduled_for?: string | null
          status?: string
          step?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_automation_runs_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "stage_automations"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_automations: {
        Row: {
          action: Database["public"]["Enums"]["automation_action"]
          automation_type: Database["public"]["Enums"]["automation_type"]
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          delay_amount: number | null
          delay_unit: string | null
          id: string
          is_active: boolean
          job_hiring_stage_id: string
          job_id: string | null
          name: string
          once_per_candidate: boolean
          position: number
          send_at: string | null
          skip_if_replied: boolean
          timing: string
          trigger: Database["public"]["Enums"]["automation_trigger"]
          trigger_days: number | null
          trigger_event: Database["public"]["Enums"]["trigger_event_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action?: Database["public"]["Enums"]["automation_action"]
          automation_type?: Database["public"]["Enums"]["automation_type"]
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          delay_amount?: number | null
          delay_unit?: string | null
          id?: string
          is_active?: boolean
          job_hiring_stage_id: string
          job_id?: string | null
          name?: string
          once_per_candidate?: boolean
          position?: number
          send_at?: string | null
          skip_if_replied?: boolean
          timing?: string
          trigger?: Database["public"]["Enums"]["automation_trigger"]
          trigger_days?: number | null
          trigger_event?: Database["public"]["Enums"]["trigger_event_type"]
          updated_at?: string
        }
        Update: {
          action?: Database["public"]["Enums"]["automation_action"]
          automation_type?: Database["public"]["Enums"]["automation_type"]
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          delay_amount?: number | null
          delay_unit?: string | null
          id?: string
          is_active?: boolean
          job_hiring_stage_id?: string
          job_id?: string | null
          name?: string
          once_per_candidate?: boolean
          position?: number
          send_at?: string | null
          skip_if_replied?: boolean
          timing?: string
          trigger?: Database["public"]["Enums"]["automation_trigger"]
          trigger_days?: number | null
          trigger_event?: Database["public"]["Enums"]["trigger_event_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_automations_job_hiring_stage_id_fkey"
            columns: ["job_hiring_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_automations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_events: {
        Row: {
          actor_id: string | null
          candidate_id: string
          entry_channel: string | null
          from_stage: string | null
          id: string
          job_id: string
          occurred_at: string
          reason: string | null
          to_stage: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          candidate_id: string
          entry_channel?: string | null
          from_stage?: string | null
          id?: string
          job_id: string
          occurred_at?: string
          reason?: string | null
          to_stage: string
        }
        Update: {
          actor_id?: string | null
          candidate_id?: string
          entry_channel?: string | null
          from_stage?: string | null
          id?: string
          job_id?: string
          occurred_at?: string
          reason?: string | null
          to_stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_interviewer_assignments: {
        Row: {
          assignment_type: string | null
          created_at: string | null
          id: string
          job_hiring_stage_id: string
          member_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_type?: string | null
          created_at?: string | null
          id?: string
          job_hiring_stage_id: string
          member_id: string
          updated_at?: string | null
        }
        Update: {
          assignment_type?: string | null
          created_at?: string | null
          id?: string
          job_hiring_stage_id?: string
          member_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stage_interviewer_assignments_job_hiring_stage_id_fkey"
            columns: ["job_hiring_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_interviewer_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_scorecard_templates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          job_hiring_stage_id: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_hiring_stage_id: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_hiring_stage_id?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_scorecard_templates_job_hiring_stage_id_fkey"
            columns: ["job_hiring_stage_id"]
            isOneToOne: false
            referencedRelation: "job_hiring_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      standard_job_titles: {
        Row: {
          canonical_title: string
          category: string | null
          confidence_score: number | null
          created_at: string | null
          id: string
          last_seen: string | null
          onet_code: string | null
          seniority_level: string | null
          source: string | null
          synonyms: string[] | null
          updated_at: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          canonical_title: string
          category?: string | null
          confidence_score?: number | null
          created_at?: string | null
          id?: string
          last_seen?: string | null
          onet_code?: string | null
          seniority_level?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          canonical_title?: string
          category?: string | null
          confidence_score?: number | null
          created_at?: string | null
          id?: string
          last_seen?: string | null
          onet_code?: string | null
          seniority_level?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: []
      }
      standard_locations: {
        Row: {
          canonical_name: string
          city: string | null
          confidence_score: number | null
          country_code: string | null
          created_at: string | null
          id: string
          is_remote: boolean | null
          last_seen: string | null
          region: string | null
          source: string | null
          synonyms: string[] | null
          updated_at: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          canonical_name: string
          city?: string | null
          confidence_score?: number | null
          country_code?: string | null
          created_at?: string | null
          id?: string
          is_remote?: boolean | null
          last_seen?: string | null
          region?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          canonical_name?: string
          city?: string | null
          confidence_score?: number | null
          country_code?: string | null
          created_at?: string | null
          id?: string
          is_remote?: boolean | null
          last_seen?: string | null
          region?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: []
      }
      standard_skills: {
        Row: {
          canonical_name: string
          category: string | null
          confidence_score: number | null
          created_at: string | null
          esco_code: string | null
          id: string
          last_seen: string | null
          onet_code: string | null
          parent_skill: string | null
          source: string | null
          synonyms: string[] | null
          updated_at: string | null
          usage_count: number | null
        }
        ComputedFields: never
        Insert: {
          canonical_name: string
          category?: string | null
          confidence_score?: number | null
          created_at?: string | null
          esco_code?: string | null
          id?: string
          last_seen?: string | null
          onet_code?: string | null
          parent_skill?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Update: {
          canonical_name?: string
          category?: string | null
          confidence_score?: number | null
          created_at?: string | null
          esco_code?: string | null
          id?: string
          last_seen?: string | null
          onet_code?: string | null
          parent_skill?: string | null
          source?: string | null
          synonyms?: string[] | null
          updated_at?: string | null
          usage_count?: number | null
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          action: string | null
          created_at: string
          details: Json | null
          error: string | null
          event_type: string
          id: string
          processed_at: string
          source: string
          stripe_customer_id: string | null
          stripe_event_id: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          details?: Json | null
          error?: string | null
          event_type: string
          id?: string
          processed_at?: string
          source?: string
          stripe_customer_id?: string | null
          stripe_event_id: string
          tenant_id?: string | null
        }
        Update: {
          action?: string | null
          created_at?: string
          details?: Json | null
          error?: string | null
          event_type?: string
          id?: string
          processed_at?: string
          source?: string
          stripe_customer_id?: string | null
          stripe_event_id?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          stripe_customer_id: string | null
          subscribed: boolean
          subscription_end: string | null
          subscription_tier: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          stripe_customer_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_tier?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          stripe_customer_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_tier?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      supported_currencies: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          symbol: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      talent_pool_runs: {
        Row: {
          budget_today: number
          collected: number
          credits_remaining: number
          credits_used: number
          cycle_end: string | null
          details: NonNullable<Json>
          dry_run: boolean
          id: string
          merged: number
          new_people: number
          ran_at: string
          reserve_applied: number
          searched: number
          skipped_company_cap: number
          spent_before: number
          stopped_reason: string | null
          summary_sent: boolean
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          budget_today?: number
          collected?: number
          credits_remaining?: number
          credits_used?: number
          cycle_end?: string | null
          details?: NonNullable<Json>
          dry_run?: boolean
          id?: string
          merged?: number
          new_people?: number
          ran_at?: string
          reserve_applied?: number
          searched?: number
          skipped_company_cap?: number
          spent_before?: number
          stopped_reason?: string | null
          summary_sent?: boolean
          tenant_id: string
        }
        Update: {
          budget_today?: number
          collected?: number
          credits_remaining?: number
          credits_used?: number
          cycle_end?: string | null
          details?: NonNullable<Json>
          dry_run?: boolean
          id?: string
          merged?: number
          new_people?: number
          ran_at?: string
          reserve_applied?: number
          searched?: number
          skipped_company_cap?: number
          spent_before?: number
          stopped_reason?: string | null
          summary_sent?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_pool_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_access_grants: {
        Row: {
          created_at: string
          ends_at: string
          expired_at: string | null
          granted_by: string
          id: string
          reason: string
          revoked_at: string | null
          revoked_by: string | null
          starts_at: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          expired_at?: string | null
          granted_by: string
          id?: string
          reason: string
          revoked_at?: string | null
          revoked_by?: string | null
          starts_at?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          expired_at?: string | null
          granted_by?: string
          id?: string
          reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          starts_at?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tenant_domains: {
        Row: {
          added_by: string
          created_at: string
          domain: string
          id: string
          tenant_id: string
          updated_at: string
          verification_method: string | null
          verification_token: string | null
          verified: boolean
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          added_by: string
          created_at?: string
          domain: string
          id?: string
          tenant_id: string
          updated_at?: string
          verification_method?: string | null
          verification_token?: string | null
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          added_by?: string
          created_at?: string
          domain?: string
          id?: string
          tenant_id?: string
          updated_at?: string
          verification_method?: string | null
          verification_token?: string | null
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_domains_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_fraud_signals: {
        Row: {
          action_taken: string | null
          amount_cents: number | null
          created_at: string
          currency: string | null
          fraud_type: string | null
          id: string
          notes: string | null
          raw_event: Json | null
          resolved_at: string | null
          resolved_by: string | null
          signal_type: string
          stripe_charge_id: string | null
          stripe_customer_id: string | null
          stripe_dispute_id: string | null
          stripe_event_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          fraud_type?: string | null
          id?: string
          notes?: string | null
          raw_event?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          signal_type: string
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_dispute_id?: string | null
          stripe_event_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          action_taken?: string | null
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          fraud_type?: string | null
          id?: string
          notes?: string | null
          raw_event?: Json | null
          resolved_at?: string | null
          resolved_by?: string | null
          signal_type?: string
          stripe_charge_id?: string | null
          stripe_customer_id?: string | null
          stripe_dispute_id?: string | null
          stripe_event_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_fraud_signals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          tenant_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_subscriptions: {
        Row: {
          billing_interval: string | null
          billing_status: string | null
          bonus_credits_purchased: number | null
          bonus_credits_used: number | null
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_end_at: string | null
          current_period_start: string | null
          dunning_failed_payment_attempts: number | null
          id: string
          last_payment_failed_at: string | null
          last_seat_count: number | null
          max_users: number | null
          seat_quantity: number
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscribed: boolean
          subscription_end: string | null
          subscription_status: string | null
          subscription_tier: string | null
          suspended_at: string | null
          suspended_reason: string | null
          tenant_id: string
          trial_end: string | null
          trial_ends_at: string | null
          trial_source: string | null
          trial_started_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string | null
          billing_status?: string | null
          bonus_credits_purchased?: number | null
          bonus_credits_used?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_end_at?: string | null
          current_period_start?: string | null
          dunning_failed_payment_attempts?: number | null
          id?: string
          last_payment_failed_at?: string | null
          last_seat_count?: number | null
          max_users?: number | null
          seat_quantity?: number
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          tenant_id: string
          trial_end?: string | null
          trial_ends_at?: string | null
          trial_source?: string | null
          trial_started_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_interval?: string | null
          billing_status?: string | null
          bonus_credits_purchased?: number | null
          bonus_credits_used?: number | null
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_end_at?: string | null
          current_period_start?: string | null
          dunning_failed_payment_attempts?: number | null
          id?: string
          last_payment_failed_at?: string | null
          last_seat_count?: number | null
          max_users?: number | null
          seat_quantity?: number
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          tenant_id?: string
          trial_end?: string | null
          trial_ends_at?: string | null
          trial_source?: string | null
          trial_started_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          about: string | null
          created_at: string
          id: string
          metadata: Json | null
          name: string
          owner_id: string | null
          settings: Json | null
          signup_source: string | null
          status: string
          subscription_plan: string | null
          subscription_renewal_date: string | null
          subscription_status: string | null
          suspended_at: string | null
          suspended_reason: string | null
          tenant_type: string
          trial_end_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          name: string
          owner_id?: string | null
          settings?: Json | null
          signup_source?: string | null
          status?: string
          subscription_plan?: string | null
          subscription_renewal_date?: string | null
          subscription_status?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          tenant_type: string
          trial_end_date?: string | null
          updated_at?: string
        }
        Update: {
          about?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          name?: string
          owner_id?: string | null
          settings?: Json | null
          signup_source?: string | null
          status?: string
          subscription_plan?: string | null
          subscription_renewal_date?: string | null
          subscription_status?: string | null
          suspended_at?: string | null
          suspended_reason?: string | null
          tenant_type?: string
          trial_end_date?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_mail_identities: {
        Row: {
          access_token: string | null
          created_at: string
          display_name: string | null
          email_address: string
          gmail_history_id: string | null
          history_id: string | null
          id: string
          imap_host: string | null
          imap_password_encrypted: string | null
          imap_port: number | null
          imap_username: string | null
          is_active: boolean
          is_default: boolean
          last_sync_at: string | null
          provider: string
          refresh_token_encrypted: string | null
          smtp_host: string | null
          smtp_password_encrypted: string | null
          smtp_port: number | null
          smtp_username: string | null
          sync_error: string | null
          sync_status: string | null
          tenant_id: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          created_at?: string
          display_name?: string | null
          email_address: string
          gmail_history_id?: string | null
          history_id?: string | null
          id?: string
          imap_host?: string | null
          imap_password_encrypted?: string | null
          imap_port?: number | null
          imap_username?: string | null
          is_active?: boolean
          is_default?: boolean
          last_sync_at?: string | null
          provider: string
          refresh_token_encrypted?: string | null
          smtp_host?: string | null
          smtp_password_encrypted?: string | null
          smtp_port?: number | null
          smtp_username?: string | null
          sync_error?: string | null
          sync_status?: string | null
          tenant_id: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          created_at?: string
          display_name?: string | null
          email_address?: string
          gmail_history_id?: string | null
          history_id?: string | null
          id?: string
          imap_host?: string | null
          imap_password_encrypted?: string | null
          imap_port?: number | null
          imap_username?: string | null
          is_active?: boolean
          is_default?: boolean
          last_sync_at?: string | null
          provider?: string
          refresh_token_encrypted?: string | null
          smtp_host?: string | null
          smtp_password_encrypted?: string | null
          smtp_port?: number | null
          smtp_username?: string | null
          sync_error?: string | null
          sync_status?: string | null
          tenant_id?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_mail_identities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      validation_point_resolutions: {
        Row: {
          association_id: string
          created_at: string
          id: string
          notes: string | null
          point_index: number
          point_question: string
          resolved_at: string
          resolved_by: string
          resolved_in_stage: string
          scorecard_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          association_id: string
          created_at?: string
          id?: string
          notes?: string | null
          point_index: number
          point_question: string
          resolved_at?: string
          resolved_by: string
          resolved_in_stage: string
          scorecard_id?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          association_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          point_index?: number
          point_question?: string
          resolved_at?: string
          resolved_by?: string
          resolved_in_stage?: string
          scorecard_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "validation_point_resolutions_association_id_fkey"
            columns: ["association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "validation_point_resolutions_scorecard_id_fkey"
            columns: ["scorecard_id"]
            isOneToOne: false
            referencedRelation: "job_stage_scorecards"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_automations: {
        Row: {
          automation_type: string
          body: string | null
          config: Json | null
          created_at: string
          created_by: string | null
          from_email: string | null
          id: string
          is_active: boolean
          subject: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          automation_type: string
          body?: string | null
          config?: Json | null
          created_at?: string
          created_by?: string | null
          from_email?: string | null
          id?: string
          is_active?: boolean
          subject?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          automation_type?: string
          body?: string | null
          config?: Json | null
          created_at?: string
          created_by?: string | null
          from_email?: string | null
          id?: string
          is_active?: boolean
          subject?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_automations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      job_openings_with_status: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          candidate_id: string | null
          candidate_name: string | null
          created_at: string | null
          fee_pct: number | null
          filled_at: string | null
          hired_association_id: string | null
          id: string | null
          job_id: string | null
          position: number | null
          req_id: string | null
          sales_deal_id: string | null
          sales_line_id: string | null
          status: string | null
          target_hire_date: string | null
          target_start_date: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "job_openings_hired_association_id_fkey"
            columns: ["hired_association_id"]
            isOneToOne: false
            referencedRelation: "job_candidate_associations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_openings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _tenant_id_root: { Args: { _tenant_id: string }; Returns: string }
      aba_routing_valid: { Args: { _r: string }; Returns: boolean }
      academy_access_grant: { Args: { _payload: Json }; Returns: Json }
      academy_country_name: { Args: { _code: string }; Returns: string }
      academy_hire_joined: { Args: { _payload: Json }; Returns: Json }
      academy_hire_setup_progress: { Args: { _payload: Json }; Returns: Json }
      academy_hire_view: { Args: { _association_id: string }; Returns: Json }
      academy_member_joined: { Args: { _payload: Json }; Returns: Json }
      academy_profile_answer: {
        Args: { _body: Json; _key: string; _status: number }
        Returns: Json
      }
      academy_profile_payload: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: Json
      }
      academy_queue_profile: {
        Args: { _by: string; _tenant_id: string; _user_id: string }
        Returns: Json
      }
      academy_send_hire: { Args: { _association_id: string }; Returns: Json }
      academy_send_profiles: {
        Args: { _tenant_id: string; _user_ids?: string[] }
        Returns: Json
      }
      accept_invitation: {
        Args: { new_user_id: string; token_input: string }
        Returns: {
          error_message: string
          member_id: string
          member_role: string
          organization_id: string
          success: boolean
          user_type: string
        }[]
      }
      activate_platform_asset: {
        Args: { asset_type_param: string; new_asset_id: string }
        Returns: undefined
      }
      admin_delete_candidate: {
        Args: { p_candidate_id: string }
        Returns: Json
      }
      admin_delete_job: { Args: { p_job_id: string }; Returns: Json }
      admin_insert_first_member: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: string
      }
      admin_manage_member: {
        Args: { p_changes: Json; p_member_id: string }
        Returns: Json
      }
      admin_manage_organization: {
        Args: { p_changes: Json; p_organization_id: string }
        Returns: Json
      }
      admin_restore_record: {
        Args: { record_id: string; table_name: string }
        Returns: Json
      }
      allocate_req_ids: {
        Args: { _count: number; _tenant_id: string }
        Returns: string[]
      }
      apollo_credit_status: {
        Args: { p_tenant: string }
        Returns: {
          configured: boolean
          cycle_end: string
          cycle_start: string
          monthly_credits: number
          remaining: number
          reserve_credits: number
          used: number
        }[]
      }
      apply_candidate_update: {
        Args: {
          p_actor?: string
          p_candidate_id: string
          p_fields: Json
          p_mode?: string
          p_source: string
        }
        Returns: Json
      }
      apply_candidate_update_internal: {
        Args: {
          p_actor: string
          p_candidate_id: string
          p_fields: Json
          p_mode: string
          p_source: string
        }
        Returns: Json
      }
      ats_person: { Args: { p_user: string }; Returns: Json }
      audit_platform_admin_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_member_record: boolean
          issue_description: string
          organization_id: string
          system_role: string
          user_email: string
          user_id: string
          user_type: string
        }[]
      }
      automation_file_access: { Args: { _name: string }; Returns: boolean }
      backfill_default_stages_to_all_jobs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      can_access_job_pipeline: { Args: { p_job_id: string }; Returns: boolean }
      can_add_tenant_user: { Args: { p_tenant_id: string }; Returns: boolean }
      can_change_hire: { Args: { _job_id: string }; Returns: boolean }
      can_edit_job: { Args: { _job_id: string }; Returns: boolean }
      can_find_contact_details: {
        Args: { _candidate: string }
        Returns: boolean
      }
      can_manage_job: { Args: { _job_id: string }; Returns: boolean }
      can_manage_job_stage: { Args: { _stage_id: string }; Returns: boolean }
      can_manage_job_team: {
        Args: {
          _job_id: string
          _role: Database["public"]["Enums"]["job_assignment_role"]
        }
        Returns: boolean
      }
      can_see_job: { Args: { _job_id: string }; Returns: boolean }
      can_view_eeo: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_job_offers: { Args: { _job_id: string }; Returns: boolean }
      cancel_stage_automation_runs: {
        Args: {
          p_association_id: string
          p_jhs_id: string
          p_keep_trigger?: Database["public"]["Enums"]["automation_trigger"]
          p_reason: string
        }
        Returns: undefined
      }
      candidate_file_access: { Args: { _name: string }; Returns: boolean }
      candidate_file_can_remove: { Args: { _name: string }; Returns: boolean }
      candidate_file_owner: { Args: { _name: string }; Returns: string }
      candidate_identity_keys: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["candidates"]["Row"],
            Database["public"]["Tables"]["candidates"]["ComputedFields"]
          >
        }
        Returns: {
          kind: string
          value: string
        }[]
      }
      candidate_reply_claim: {
        Args: { _limit?: number }
        Returns: {
          action_url: string
          alert_id: string
          attachments: Json
          body_html: string
          body_text: string
          candidate_email: string
          candidate_name: string
          in_inbox: boolean
          job_title: string
          received_at: string
          subject: string
          time_zone: string
          to_email: string
          to_name: string
          wants_email: boolean
        }[]
      }
      candidate_reply_finish: {
        Args: { _error?: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      candidate_reply_recipients: {
        Args: {
          _log: Omit<
            Database["public"]["Tables"]["email_logs"]["Row"],
            Database["public"]["Tables"]["email_logs"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      candidate_search_document: {
        Args: {
          p_bio: string
          p_company: string
          p_role: string
          p_skills: string[]
          p_standard: string
          p_summary: string
          p_title: string
        }
        Returns: unknown
      }
      candidate_title_document: {
        Args: { p_role: string; p_standard: string; p_title: string }
        Returns: unknown
      }
      candidate_tracked_fields: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      candidate_visible: { Args: { _candidate_id: string }; Returns: boolean }
      candidates_due_for_notice: {
        Args: { p_limit: number; p_tenant: string }
        Returns: {
          candidate_id: string
          created_at: string
          email: string
          first_name: string
          source: string
        }[]
      }
      candidates_due_for_refresh: {
        Args: { p_limit: number; p_tenant: string }
        Returns: {
          candidate_id: string
        }[]
      }
      candidates_due_for_retention: {
        Args: { p_limit: number; p_tenant: string }
        Returns: {
          candidate_id: string
          email: string
          first_name: string
          last_contact: string
        }[]
      }
      carry_stage_history: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      carry_stage_history_internal: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      categorize_skills: {
        Args: { generated_skills: Json; manual_skills: string[] }
        Returns: Json
      }
      change_hire_credit: {
        Args: {
          p_opening_id: string
          p_recruiter_id: string
          p_sourcer_id: string
        }
        Returns: undefined
      }
      chat_bump_rate_limit: {
        Args: {
          p_max: number
          p_scope: string
          p_scope_key: string
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          current_count: number
        }[]
      }
      check_application_limits:
        | {
            Args: {
              candidate_email_param: string
              job_id_param: string
              organization_id_param: string
            }
            Returns: Json
          }
        | {
            Args: {
              candidate_email_param: string
              job_id_param: string
              organization_id_param: string
              tenant_id_param?: string
            }
            Returns: Json
          }
      check_email_rate_limit: { Args: { p_tenant_id: string }; Returns: Json }
      check_onboarding_task_completion: {
        Args: { p_tenant_id: string; p_user_id: string }
        Returns: undefined
      }
      check_org_hierarchy_role_access: {
        Args: { _organization_id: string; _required_role: string }
        Returns: boolean
      }
      check_recursion_safety: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      check_seat_limit: {
        Args: { p_tenant_id: string }
        Returns: {
          allowed: boolean
          billing_status: string
          current_seats: number
          is_trial: boolean
          over_limit_count: number
          seat_limit: number
        }[]
      }
      check_tenant_member_role: {
        Args: { required_role: string; tenant_id_param: string }
        Returns: boolean
      }
      clabe_bank: { Args: { _c: string }; Returns: string }
      clabe_valid: { Args: { _c: string }; Returns: boolean }
      classify_job_title: {
        Args: { p_title: string }
        Returns: {
          family: string
          seniority: string
          std_title: string
        }[]
      }
      cleanup_expired_cache_rows: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cleanup_expired_draft_conversations: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_invitations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      comment_people: {
        Args: { _candidate_id: string }
        Returns: {
          avatar_url: string
          email: string
          name: string
          user_id: string
        }[]
      }
      company_key: { Args: { p: string }; Returns: string }
      consume_bonus_credits: {
        Args: { p_credits_to_consume: number; p_tenant_id: string }
        Returns: number
      }
      contact_details_rescore: {
        Args: { _candidates: string[] }
        Returns: number
      }
      contact_lookup_allowed: {
        Args: { _candidate: string; _user: string }
        Returns: boolean
      }
      contact_value: {
        Args: { p_elem: string; p_key: string }
        Returns: string
      }
      convert_to_base: {
        Args: {
          p_amount: number
          p_currency: string
          p_date: string
          p_tenant_id: string
        }
        Returns: {
          base_amount: number
          base_currency: string
          fx_rate: number
          fx_rate_date: string
          fx_rate_source: string
        }[]
      }
      copy_platform_template_to_tenant: {
        Args: {
          p_target_tenant_id: string
          p_template_id: string
          p_template_table: string
        }
        Returns: string
      }
      country_name: { Args: { _text: string }; Returns: string }
      create_candidate_list_with_reviewers: {
        Args: {
          p_block_screenshots: boolean
          p_candidate_ids: string[]
          p_description: string
          p_expires_at: string
          p_message: string
          p_name: string
          p_notify_on_activity: boolean
          p_reviewers: Json
          p_tenant_id: string
        }
        Returns: string
      }
      debug_user_permissions: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_see_all_orgs: boolean
          current_user_id: string
          member_count: number
          organization_id: string
          system_role: string
          user_type: string
        }[]
      }
      decode_percent_encoded: { Args: { raw_url: string }; Returns: string }
      decrypt_refresh_token: {
        Args: { encrypted_token: string }
        Returns: string
      }
      diagnose_user_auth: {
        Args: { target_user_id?: string }
        Returns: {
          check_name: string
          details: Json
          status: string
        }[]
      }
      dossier_share_can_manage: {
        Args: { _association_id: string }
        Returns: boolean
      }
      dossier_share_is_live: {
        Args: { _association_id: string }
        Returns: boolean
      }
      duplicate_job_posting: {
        Args: {
          new_description?: string
          new_details?: Json
          new_title?: string
          source_posting_id: string
        }
        Returns: string
      }
      eeo_report: {
        Args: {
          p_from?: string
          p_job?: string
          p_tenant: string
          p_to?: string
        }
        Returns: Json
      }
      email_attachment_orphans: {
        Args: { p_limit?: number }
        Returns: {
          name: string
          size: number
        }[]
      }
      email_is_automatic: {
        Args: { _from: string; _headers: Json; _subject: string }
        Returns: boolean
      }
      email_snippet_unescape: { Args: { _s: string }; Returns: string }
      email_text_unmangle: { Args: { _s: string }; Returns: string }
      emit_notification: {
        Args: {
          _action_url: string
          _actor_avatar_url: string
          _actor_name: string
          _actor_user_id: string
          _candidate_id: string
          _category: Database["public"]["Enums"]["notification_category"]
          _entity_id: string
          _entity_kind: string
          _job_id: string
          _metadata: Json
          _preview: string
          _subtitle: string
          _tenant_id: string
          _title: string
          _user_id: string
        }
        Returns: string
      }
      encrypt_refresh_token: { Args: { token: string }; Returns: string }
      enqueue_job_event: {
        Args: { p_event: string; p_job: string }
        Returns: undefined
      }
      enqueue_opening_event: {
        Args: { _event: string; _opening_id: string }
        Returns: undefined
      }
      enqueue_stage_automation_runs: {
        Args: {
          p_association_id: string
          p_jhs_id: string
          p_trigger: Database["public"]["Enums"]["automation_trigger"]
        }
        Returns: number
      }
      ensure_default_deal_stages: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      execute_candidate_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      extract_domain_from_email: { Args: { email: string }; Returns: string }
      extract_linkedin_slug: { Args: { raw_url: string }; Returns: string }
      field_value_key: {
        Args: { p_field: string; p_value: string }
        Returns: string
      }
      find_candidate_matches: {
        Args: { p_exclude?: string; p_payload: Json; p_tenant: string }
        Returns: {
          candidate_id: string
          conflict: boolean
          conflict_reason: string
          reasons: string[]
          strength: string
        }[]
      }
      find_tenant_candidate: {
        Args: {
          p_apollo_id: string
          p_email: string
          p_linkedin: string
          p_tenant: string
        }
        Returns: string
      }
      fit_job_movements: {
        Args: { p_job_id: string }
        Returns: {
          association_id: string
          cause: string
          moved_at: string
          previous_score: number
          score: number
        }[]
      }
      fit_job_text: { Args: { t: string }; Returns: string }
      fit_queue_acquire_lease: { Args: { _seconds: number }; Returns: boolean }
      fit_queue_cancel_job_rescore: {
        Args: { p_job_id: string }
        Returns: number
      }
      fit_queue_job_rescore_pending: {
        Args: { p_job_id: string }
        Returns: number
      }
      fit_queue_job_status: {
        Args: { p_job_id: string }
        Returns: {
          association_id: string
          due: boolean
          due_at: string
        }[]
      }
      fit_queue_rescore: {
        Args: { p_association_ids: string[] }
        Returns: number
      }
      fit_queue_sweep: { Args: Record<PropertyKey, never>; Returns: undefined }
      fit_queue_wake: { Args: Record<PropertyKey, never>; Returns: undefined }
      generate_invite_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      geo_cities_search: {
        Args: {
          _country: string
          _limit?: number
          _q?: string
          _region?: string
        }
        Returns: {
          id: number
          name: string
          population: number
          region_code: string
          region_name: string
        }[]
      }
      geo_fold: { Args: { _t: string }; Returns: string }
      get_all_feature_flags: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          description: string
          flag_name: string
          is_active: boolean
          updated_at: string
        }[]
      }
      get_audit_logs: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          action: string
          created_at: string
          id: string
          ip_address: unknown
          new_values: Json
          old_values: Json
          record_id: string
          table_name: string
          user_agent: string
          user_id: string
        }[]
      }
      get_candidate_activities: {
        Args: { p_candidate_id: string; p_job_id?: string }
        Returns: {
          activity_type: Database["public"]["Enums"]["activity_type"]
          author_email: string
          author_first_name: string
          author_last_name: string
          created_at: string
          description: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
          organization_id: string
          title: string
          user_id: string
        }[]
      }
      get_candidate_kpis: {
        Args: { _tenant_id: string }
        Returns: {
          awaiting_outreach: number
          favorites: number
          in_active_pipeline: number
          new_this_week: number
          total: number
        }[]
      }
      get_candidate_tenant_id: {
        Args: { candidate_id_param: string }
        Returns: string
      }
      get_candidates_awaiting_outreach: {
        Args: { _tenant_id: string }
        Returns: string[]
      }
      get_fallback_interviewer_id: {
        Args: { booking_id: string }
        Returns: string
      }
      get_feature_flag: { Args: { flag_name_param: string }; Returns: boolean }
      get_invite_expiry: { Args: Record<PropertyKey, never>; Returns: string }
      get_member_display_info: {
        Args: { member_user_id: string }
        Returns: {
          email: string
          first_name: string
          last_name: string
        }[]
      }
      get_member_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_org_hierarchy: {
        Args: { root_org_id: string }
        Returns: {
          id: string
        }[]
      }
      get_org_tenant_id: { Args: { org_id: string }; Returns: string }
      get_pipeline_global_metrics: {
        Args: {
          job_statuses?: string[]
          search_term?: string
          user_ids?: string[]
        }
        Returns: Json
      }
      get_pipeline_job_metrics: {
        Args: { job_ids: string[] }
        Returns: {
          active_candidates: number
          job_id: string
          overall_hired_count: number
          overall_start_count: number
          stages: Json
        }[]
      }
      get_platform_tenant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_public_booking_profile: {
        Args: { p_short_code: string }
        Returns: {
          avatar_url: string
          first_name: string
          last_name: string
        }[]
      }
      get_public_tenant_info: {
        Args: { p_tenant_id: string }
        Returns: {
          about: string
          id: string
          name: string
        }[]
      }
      get_stage_deletion_impact: {
        Args: { stage_id_param: string }
        Returns: {
          candidates_to_application_review_count: number
          candidates_to_prior_stage_count: number
          jobs_where_stage_is_first_count: number
          total_candidates_affected: number
          total_jobs_affected: number
        }[]
      }
      get_tenant_base_currency: {
        Args: { p_tenant_id: string }
        Returns: string
      }
      get_tenant_billable_seat_count: {
        Args: { tenant_id_param: string }
        Returns: number
      }
      get_tenant_bonus_credits: {
        Args: { p_tenant_id: string }
        Returns: number
      }
      get_tenant_credit_limits: {
        Args: { p_tenant_id: string }
        Returns: {
          collect_limit: number
          search_limit: number
        }[]
      }
      get_tenant_for_verified_domain: {
        Args: { p_domain: string }
        Returns: string
      }
      get_tenant_id_for_user: { Args: { p_user_id: string }; Returns: string }
      get_user_email: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_member_data: {
        Args: Record<PropertyKey, never>
        Returns: {
          member_role: string
          organization_id: string
          user_type: string
        }[]
      }
      get_user_org_hierarchy: {
        Args: Record<PropertyKey, never>
        Returns: {
          org_id: string
        }[]
      }
      get_user_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_user_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_type: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_type_secure: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      google_token_key: { Args: Record<PropertyKey, never>; Returns: string }
      has_talent_pool_seat: {
        Args: { _tenant_id: string; _user_id?: string }
        Returns: boolean
      }
      has_workspace_wide_access: {
        Args: { _tenant_id: string }
        Returns: boolean
      }
      helper_can_act_on_job: { Args: { p_job: string }; Returns: boolean }
      helper_mark_activities: {
        Args: { p_candidate: string; p_job: string }
        Returns: undefined
      }
      helper_move_stage: {
        Args: { p_candidate: string; p_job: string; p_stage: string }
        Returns: Json
      }
      helper_opens_last_hour: { Args: { _user: string }; Returns: number }
      helper_outreach_today: {
        Args: { _action: string; _user: string }
        Returns: number
      }
      helper_reject: {
        Args: {
          p_candidate: string
          p_email: string
          p_job: string
          p_notes: string
          p_reason: string
          p_template: string
        }
        Returns: Json
      }
      helper_reject_preview: {
        Args: { p_candidates: string[]; p_job: string }
        Returns: Json
      }
      helper_rejection_sender: { Args: { p_job: string }; Returns: string }
      helper_rejection_template: {
        Args: { p_job: string; p_reason: string; p_template: string }
        Returns: string
      }
      helper_restore: {
        Args: { p_candidate: string; p_job: string }
        Returns: Json
      }
      helper_runs_today: { Args: { _user: string }; Returns: number }
      helper_scorecards_owed: {
        Args: { p_association: string; p_stage: string }
        Returns: number
      }
      helper_stage_name: { Args: { p_stage: string }; Returns: string }
      helper_undo_move: {
        Args: {
          p_back_to: string
          p_candidate: string
          p_entered_at: string
          p_job: string
          p_moved_to: string
        }
        Returns: Json
      }
      hire_offer_for: {
        Args: { p_candidate: string; p_job: string; p_opening: string }
        Returns: string
      }
      hire_salary_sync: { Args: { p_opening: string }; Returns: boolean }
      home_task_add_items: {
        Args: { _files: Json; _links: Json; _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_can_act: { Args: { _job: string }; Returns: boolean }
      home_task_ensure: {
        Args: { _association: string; _jhs: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_extend: {
        Args: { _due: string; _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_handed_in: {
        Args: { _actor: string; _again: boolean; _task: string }
        Returns: undefined
      }
      home_task_log: {
        Args: {
          _event: string
          _extra?: Json
          _task: string
          _title: string
          _user: string
        }
        Returns: undefined
      }
      home_task_mark_sent: {
        Args: { _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_mark_sent_as: {
        Args: { _task: string; _user: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_new_code: { Args: Record<PropertyKey, never>; Returns: string }
      home_task_public_submit: {
        Args: { _code: string; _files: Json; _links: Json; _note: string }
        Returns: Json
      }
      home_task_public_view: {
        Args: { _code: string; _record_open?: boolean }
        Returns: Json
      }
      home_task_reopen: {
        Args: { _due?: string; _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_review_recipients: {
        Args: { _task: string }
        Returns: {
          email: string
          first_name: string
          user_id: string
        }[]
      }
      home_task_reviewers: { Args: { _jhs: string }; Returns: string[] }
      home_task_row_for_team: {
        Args: { _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_scored: { Args: { _task: string }; Returns: boolean }
      home_task_set_item_removed: {
        Args: { _item: string; _removed: boolean }
        Returns: undefined
      }
      home_task_set_shown: {
        Args: { _shown: boolean; _task: string }
        Returns: {
          association_id: string
          candidate_id: string
          closed_at: string | null
          closed_reason: string | null
          code: string
          created_at: string
          due_at: string | null
          id: string
          jhs_id: string
          job_id: string
          note: string | null
          opened_at: string | null
          reopened_at: string | null
          sent_at: string | null
          sent_by: string | null
          shown_to_client: boolean
          submitted_at: string | null
          submitted_by_team: string | null
          submitted_late: boolean
          tenant_id: string
          updated_at: string
          updated_submission_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "home_tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      home_task_state: { Args: { _task: string }; Returns: string }
      iban_valid: { Args: { _iban: string }; Returns: boolean }
      identity_email: { Args: { p: string }; Returns: string }
      identity_phone: { Args: { p: string }; Returns: string }
      inbox_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      inbox_access_of: { Args: { _uid: string }; Returns: boolean }
      inbox_base: {
        Args: { _uid: string }
        Returns: {
          candidate_email: string
          candidate_id: string
          candidate_name: string
          done_at: string
          has_attachments: boolean
          has_received: boolean
          has_sent: boolean
          job_id: string
          job_title: string
          last_at: string
          last_direction: string
          last_received_at: string
          message_count: number
          snippet: string
          subject: string
          thread_id: string
          unread: boolean
        }[]
      }
      inbox_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      inbox_mark: {
        Args: { _action: string; _thread_ids: string[] }
        Returns: number
      }
      inbox_thread: { Args: { _thread_id: string }; Returns: Json }
      inbox_threads: {
        Args: {
          _before_at?: string
          _before_thread?: string
          _folder?: string
          _job_id?: string
          _limit?: number
          _search?: string
        }
        Returns: {
          candidate_email: string
          candidate_id: string
          candidate_name: string
          done: boolean
          has_attachments: boolean
          job_id: string
          job_title: string
          last_at: string
          last_direction: string
          message_count: number
          snippet: string
          subject: string
          thread_id: string
          unread: boolean
        }[]
      }
      increment_sourcing_usage: {
        Args: {
          p_billing_cycle_start: string
          p_credit_type: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      increment_term_usage: {
        Args: { table_name: string; term_name: string }
        Returns: undefined
      }
      interview_notes_lookup_sweep: {
        Args: { p_limit?: number; p_since?: string }
        Returns: number
      }
      interview_notes_retry: { Args: { p_booking: string }; Returns: Json }
      invite_token_status: {
        Args: { token_input: string }
        Returns: {
          invite_email: string
          organization_name: string
          state: string
        }[]
      }
      is_active_member: { Args: { _tenant_id: string }; Returns: boolean }
      is_ats_admin: { Args: { _tenant_id: string }; Returns: boolean }
      is_email_suppressed: { Args: { p_email: string }; Returns: boolean }
      is_in_quiet_hours: { Args: { _user_id: string }; Returns: boolean }
      is_job_sourcer: { Args: { _job_id: string }; Returns: boolean }
      is_org_owner: { Args: { p_org_id: string }; Returns: boolean }
      is_os_admin: { Args: { _tenant_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_public_email_domain: { Args: { domain: string }; Returns: boolean }
      is_sourcing_project_creator: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_tenant_admin: { Args: { _tenant_id: string }; Returns: boolean }
      is_trial_expired: { Args: { tenant_id_param: string }; Returns: boolean }
      is_user_assigned_to_job: {
        Args: { job_id_param: string; user_id_param?: string }
        Returns: boolean
      }
      job_access_enforced: { Args: { _tenant_id: string }; Returns: boolean }
      job_auto_reject: {
        Args: { _association_id: string; _detail: string; _rule: string }
        Returns: undefined
      }
      job_band_period_guess: { Args: { p_job: string }; Returns: string }
      job_close_reason_label: { Args: { p_reason: string }; Returns: string }
      job_code_new: { Args: Record<PropertyKey, never>; Returns: string }
      job_digest_claim: {
        Args: { _limit?: number }
        Returns: {
          content: Json
          day: string
          email: string
          name: string
          user_id: string
        }[]
      }
      job_digest_finish: {
        Args: { _day: string; _error?: string; _ok: boolean; _user_id: string }
        Returns: undefined
      }
      job_digest_prepare: { Args: Record<PropertyKey, never>; Returns: number }
      job_entry_stage: { Args: { p_job: string }; Returns: string }
      job_file_job: { Args: { p_name: string }; Returns: string }
      job_has_active_posting: {
        Args: { job_id_param: string }
        Returns: boolean
      }
      job_is_internal: { Args: { _job_id: string }; Returns: boolean }
      job_opening_active_offer: {
        Args: { _opening_id: string }
        Returns: string
      }
      job_plan_apply: {
        Args: { _ids?: string[]; _job: string }
        Returns: undefined
      }
      job_plan_order: {
        Args: { _ids?: string[]; _job: string }
        Returns: undefined
      }
      job_plan_ranked: {
        Args: { _ids?: string[]; _job: string }
        Returns: {
          id: string
          rn: number
        }[]
      }
      job_rejection_sender: { Args: { _job_id: string }; Returns: string }
      job_screening_verdict: {
        Args: { _association_id: string }
        Returns: {
          detail: string
          rule: string
        }[]
      }
      job_seat_role_label: {
        Args: { _role: Database["public"]["Enums"]["job_assignment_role"] }
        Returns: string
      }
      job_setup_checks: { Args: { p_job: string }; Returns: Json }
      job_stage_has_history: { Args: { _stage: string }; Returns: boolean }
      job_stage_remove: {
        Args: { _move_to?: string; _stage: string }
        Returns: Json
      }
      job_stage_restore: { Args: { _stage: string }; Returns: undefined }
      job_team_recipients: { Args: { _job_id: string }; Returns: string[] }
      library_editor: { Args: Record<PropertyKey, never>; Returns: boolean }
      linkedin_slug: { Args: { p_url: string }; Returns: string }
      location_countries: { Args: { _locations: string[] }; Returns: string[] }
      log_activity: {
        Args: {
          p_activity_type: Database["public"]["Enums"]["activity_type"]
          p_description?: string
          p_entity_id?: string
          p_entity_type?: string
          p_metadata?: Json
          p_organization_id: string
          p_tenant_id?: string
          p_title: string
          p_user_id: string
        }
        Returns: string
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_new_values?: Json
          p_old_values?: Json
          p_record_id?: string
          p_table_name?: string
          p_user_id?: string
        }
        Returns: string
      }
      mark_hired: {
        Args: {
          p_application_id: string
          p_close_job?: boolean
          p_opening_id: string
          p_recruiter_id?: string
          p_sourcer_id?: string
          p_start_date: string
        }
        Returns: {
          job_closed: boolean
          openings_remaining: number
          req_id: string
        }[]
      }
      market_hires: {
        Args: { p_tenant: string }
        Returns: {
          candidate_id: string
          hired_on: string
          job_id: string
          opening_id: string
          req_id: string
          salary_amount: number
          salary_currency: string
          salary_month_base: number
          salary_period: string
        }[]
      }
      market_job_links: {
        Args: { p_tenant: string }
        Returns: {
          added_at: string
          applied: boolean
          budget_max_month_base: number
          budget_min_month_base: number
          candidate_id: string
          client_id: string
          client_name: string
          job_id: string
          job_status: string
          job_title: string
          rejection_reason: string
          stage_name: string
          stage_type: string
          status: string
        }[]
      }
      market_past_companies: {
        Args: { p_tenant: string }
        Returns: {
          candidate_id: string
          company: string
        }[]
      }
      market_talent_rows: {
        Args: { p_tenant: string }
        Returns: {
          base_currency: string
          city: string
          company: string
          country: string
          created_at: string
          id: string
          in_pipeline: boolean
          role_family: string
          salary_month_base: number
          seniority: string
          skills: string[]
          source: string
          specialization: string
          state: string
          title: string
          years_experience: number
        }[]
      }
      merge_candidate_payload: {
        Args: {
          p_actor?: string
          p_incoming: Json
          p_merged?: string
          p_resolutions?: Json
          p_resume?: Json
          p_surviving: string
        }
        Returns: Json
      }
      merge_candidate_payload_tracked: {
        Args: {
          p_actor?: string
          p_incoming: Json
          p_merged?: string
          p_resolutions?: Json
          p_resume?: Json
          p_surviving: string
        }
        Returns: Json
      }
      move_candidates_off_library_stage: {
        Args: { p_stage_id: string }
        Returns: number
      }
      my_job_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      next_morning_nine: { Args: { _email: string }; Returns: string }
      next_req_ids: {
        Args: { _count: number; _tenant_id: string }
        Returns: string[]
      }
      nightly_storage_cleanup: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      normalize_linkedin_slug: { Args: { raw_url: string }; Returns: string }
      offer_approval_announce: {
        Args: { _request_id: string }
        Returns: undefined
      }
      offer_approval_claim_notices: {
        Args: { _limit?: number }
        Returns: {
          approver_email: string
          approver_name: string
          candidate_id: string
          candidate_name: string
          company: string
          job_id: string
          job_title: string
          kind: string
          notice_id: string
          requested_by_name: string
          wants_email: boolean
        }[]
      }
      offer_approval_claim_notices_v2: {
        Args: { _limit?: number }
        Returns: {
          approver_email: string
          approver_name: string
          candidate_id: string
          candidate_name: string
          company: string
          job_id: string
          job_title: string
          kind: string
          notice_id: string
          nudged_by_name: string
          requested_by_name: string
          wants_email: boolean
        }[]
      }
      offer_approval_claim_outcomes: {
        Args: { _limit?: number }
        Returns: {
          approver_names: string[]
          candidate_id: string
          candidate_name: string
          company: string
          job_id: string
          job_title: string
          last_approver_name: string
          outcome_id: string
          requester_email: string
          requester_name: string
          wants_email: boolean
        }[]
      }
      offer_approval_decide: {
        Args: { _decision: string; _notes?: string; _step_id: string }
        Returns: Json
      }
      offer_approval_finish_notice: {
        Args: { _error?: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      offer_approval_finish_outcome: {
        Args: { _error?: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      offer_approval_is_approver: {
        Args: { _request_id: string }
        Returns: boolean
      }
      offer_approval_queue_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      offer_approval_recall: { Args: { _request_id: string }; Returns: Json }
      offer_approval_remind: { Args: { _request_id: string }; Returns: Json }
      offer_approval_request_offer_team: {
        Args: { _request_id: string }
        Returns: boolean
      }
      offer_approval_slack_turns: {
        Args: { _request: string }
        Returns: undefined
      }
      offer_approval_sync: { Args: { _request_id: string }; Returns: undefined }
      offer_approval_trail_complete: {
        Args: { _request_id: string }
        Returns: undefined
      }
      offer_approval_turn_started: { Args: { _step: string }; Returns: string }
      offer_base_salary: { Args: { _fv: Json }; Returns: Json }
      offer_can_send: { Args: { _offer_id: string }; Returns: Json }
      offer_chain_is_approver: { Args: { _chain_id: string }; Returns: boolean }
      offer_form_base_field: { Args: { p_form: string }; Returns: string }
      offer_form_duplicate: {
        Args: { p_form_id: string; p_name?: string }
        Returns: string
      }
      offer_form_last_section: { Args: { _form_id: string }; Returns: string }
      offer_letter_base_salary: { Args: { p_offer: string }; Returns: Json }
      offer_letter_is_approver: {
        Args: { _offer_id: string }
        Returns: boolean
      }
      offer_salary_value: { Args: { p_raw: string }; Returns: Json }
      offer_send_refusal: { Args: { _reason: string }; Returns: string }
      offer_trail_log: {
        Args: {
          _candidate: string
          _description: string
          _job: string
          _meta: Json
          _title: string
          _type: Database["public"]["Enums"]["activity_type"]
          _user: string
        }
        Returns: undefined
      }
      offer_trail_name: { Args: { _user: string }; Returns: string }
      organization_has_active_public_posting: {
        Args: { org_id_param: string }
        Returns: boolean
      }
      os_account_alerts_claim: {
        Args: { _limit?: number }
        Returns: {
          account_label: string
          account_last4: string
          alert_id: string
          bank_name: string
          changed_at: string
          changed_by_name: string
          kind: string
          label: string
          person_name: string
          to_email: string
        }[]
      }
      os_active_people: {
        Args: { _tenant_id: string }
        Returns: {
          avatar_url: string
          birth_date: string
          country_code: string
          max_open_jobs: number
          member_id: string
          name: string
          start_date: string
          user_id: string
        }[]
      }
      os_bank_alerts_claim: {
        Args: { _limit?: number }
        Returns: {
          account_label: string
          account_last4: string
          alert_id: string
          bank_name: string
          changed_at: string
          changed_by_name: string
          person_name: string
          to_email: string
        }[]
      }
      os_bank_alerts_finish: {
        Args: { _error?: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      os_bank_details: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: {
          account_label: string
          account_last4: string
          account_type: string
          bank_name: string
          can_edit: boolean
          can_reveal: boolean
          country_code: string
          currency: string
          has_details: boolean
          holder_name: string
          kind: string
          routing_number: string
          swift: string
          updated_at: string
          updated_by_name: string
        }[]
      }
      os_bank_key: { Args: Record<PropertyKey, never>; Returns: string }
      os_can_see_bank: { Args: { _tenant_id: string }; Returns: boolean }
      os_commission_alerts_claim: {
        Args: { _limit?: number }
        Returns: {
          alert_id: string
          created_at: string
          detail: Json
          kind: string
          person_name: string
          to_email: string
        }[]
      }
      os_commission_alerts_finish: {
        Args: { _error?: string; _id: string; _ok: boolean }
        Returns: undefined
      }
      os_commission_rate: {
        Args: { _on?: string; _role_key: string; _tenant_id: string }
        Returns: number
      }
      os_commission_rate_record: {
        Args: { _detail: string; _id: string; _ok: boolean; _retry: boolean }
        Returns: undefined
      }
      os_commission_role_key: {
        Args: { _label: string; _tenant_id: string }
        Returns: string
      }
      os_commission_role_record: {
        Args: {
          _detail: string
          _id: string
          _ok: boolean
          _retry: boolean
          _updated_at: string
        }
        Returns: undefined
      }
      os_commission_rule_record: {
        Args: { _detail: string; _id: string; _ok: boolean; _retry: boolean }
        Returns: undefined
      }
      os_commission_rules_in_force: {
        Args: { _on?: string; _tenant_id: string }
        Returns: {
          amount: number | null
          applies_to: string
          basis: string
          client: string
          created_at: string
          created_by: string | null
          currency: string | null
          effective_from: string
          fees: string[] | null
          id: string
          months: number | null
          note: string | null
          partner_items: string
          payable_on: string
          pct: number | null
          role_id: string
          series_id: string
          stopped: boolean
          sync_attempts: number
          sync_error: string | null
          sync_status: string
          synced_at: string | null
          tenant_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "os_commission_rules"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      os_country_label: { Args: { _code: string }; Returns: string }
      os_google_broken: {
        Args: { _active: boolean; _message: string; _status: string }
        Returns: boolean
      }
      os_holidays_between: {
        Args: {
          _countries: string[]
          _days: number
          _from: string
          _tenant_id: string
        }
        Returns: Json
      }
      os_holidays_sync: { Args: { _queue?: boolean }; Returns: Json }
      os_invite_request: {
        Args: {
          _action: string
          _app: string
          _tenant_id: string
          _user_id: string
        }
        Returns: Json
      }
      os_is_external: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      os_member_bank_reveal: {
        Args: { _actor_email: string; _email: string; _payout: string }
        Returns: string
      }
      os_member_invoice_details: {
        Args: { _actor_email: string; _email: string; _invoice: string }
        Returns: Json
      }
      os_money_text: {
        Args: { _amount: number; _currency: string }
        Returns: string
      }
      os_my_bundle_id: { Args: { _tenant_id: string }; Returns: string }
      os_next_occurrence: {
        Args: { _d: string; _from: string }
        Returns: string
      }
      os_offboard_ats: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: Json
      }
      os_offboard_guard: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: undefined
      }
      os_offboard_preview: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: Json
      }
      os_people: {
        Args: { _tenant_id: string }
        Returns: {
          active_jobs: number
          avatar_url: string
          bundle_id: string
          closed_jobs: number
          email: string
          first_name: string
          google_email: string
          google_status: string
          grants: Json
          last_name: string
          last_sign_in_at: string
          member_id: string
          member_status: string
          profile_status: string
          system_role: string
          user_id: string
          user_type: string
        }[]
      }
      os_people_bells: { Args: Record<PropertyKey, never>; Returns: number }
      os_people_dashboard: { Args: { _tenant_id: string }; Returns: Json }
      os_person_document_can_read: {
        Args: { p_name: string }
        Returns: boolean
      }
      os_person_document_tenant: { Args: { p_name: string }; Returns: string }
      os_person_performance: {
        Args: {
          _from: string
          _tenant_id: string
          _to: string
          _user_id: string
        }
        Returns: Json
      }
      os_profile_missing: {
        Args: { _tenant: string; _user: string }
        Returns: string[]
      }
      os_reactivate_ats: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: Json
      }
      os_remove_tax_id: {
        Args: { _tenant_id: string; _type_key: string; _user_id: string }
        Returns: undefined
      }
      os_resend_access: {
        Args: { _app: string; _tenant_id: string; _user_id: string }
        Returns: string
      }
      os_reveal_bank_account: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: string
      }
      os_reveal_tax_id: {
        Args: { _tenant_id: string; _type_key: string; _user_id: string }
        Returns: string
      }
      os_save_bank_details: {
        Args: {
          _account: string
          _account_type?: string
          _bank_name: string
          _country_code?: string
          _currency?: string
          _holder_name: string
          _kind: string
          _routing_number?: string
          _swift?: string
          _tenant_id: string
          _user_id: string
        }
        Returns: undefined
      }
      os_save_tax_id: {
        Args: {
          _tenant_id: string
          _type_key: string
          _user_id: string
          _value: string
        }
        Returns: undefined
      }
      os_set_app_role: {
        Args: {
          _app: string
          _role: string
          _tenant_id: string
          _user_id: string
        }
        Returns: undefined
      }
      os_sync_enqueue: {
        Args: {
          _actor: string
          _app: string
          _role: string
          _tenant_id: string
          _user_id: string
        }
        Returns: string
      }
      os_sync_enqueue_existing: {
        Args: { _app: string; _tenant_id: string }
        Returns: number
      }
      os_sync_record: {
        Args: {
          _detail: string
          _id: string
          _ok: boolean
          _outcome: string
          _retry: boolean
        }
        Returns: undefined
      }
      os_tax_id_bell: {
        Args: {
          _label: string
          _removed: boolean
          _tenant_id: string
          _user_id: string
        }
        Returns: undefined
      }
      os_tax_id_guard: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: undefined
      }
      os_tax_ids: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: Json
      }
      os_team_calendar: { Args: { _tenant_id: string }; Returns: Json }
      os_today: { Args: Record<PropertyKey, never>; Returns: string }
      person_name_key: { Args: { p: string }; Returns: string }
      person_names_match: { Args: { a: string; b: string }; Returns: boolean }
      pipeline_last_activity: {
        Args: { p_job_id: string }
        Returns: {
          candidate_id: string
          last_activity_at: string
        }[]
      }
      platform_remove_workspace: {
        Args: { p_actor: string; p_apply?: boolean; p_tenant_id: string }
        Returns: Json
      }
      pool_builder_secret_matches: {
        Args: { p_secret: string }
        Returns: boolean
      }
      possible_duplicate_pairs: {
        Args: { p_tenant: string }
        Returns: {
          candidate_a: string
          candidate_b: string
          reasons: string[]
          strength: string
        }[]
      }
      posting_current_slug: { Args: { _slug: string }; Returns: string }
      posting_share_code: { Args: Record<PropertyKey, never>; Returns: string }
      privacy_hash: {
        Args: { p_kind: string; p_value: string }
        Returns: string
      }
      privacy_suppress_candidate: {
        Args: { p_candidate_id: string; p_reason?: string }
        Returns: number
      }
      provenance_source_for: { Args: { p_source: string }; Returns: string }
      queue_done_today: { Args: Record<PropertyKey, never>; Returns: number }
      queue_home_tasks: {
        Args: Record<PropertyKey, never>
        Returns: {
          association_id: string
          candidate_id: string
          candidate_name: string
          jhs_id: string
          job_id: string
          job_title: string
          stage_name: string
          submitted_at: string
          submitted_late: boolean
          task_id: string
        }[]
      }
      queue_replies: {
        Args: { _days?: number }
        Returns: {
          candidate_id: string
          candidate_name: string
          email_id: string
          job_id: string
          job_title: string
          message_id: string
          received_at: string
          subject: string
          thread_id: string
        }[]
      }
      queue_reply_mark: {
        Args: { _done: boolean; _thread_ids: string[] }
        Returns: number
      }
      reassign_candidates_for_stage: {
        Args: { stage_id_param: string }
        Returns: undefined
      }
      recompute_all_deal_bases: {
        Args: { p_tenant_id?: string }
        Returns: {
          deals_updated: number
          payments_updated: number
        }[]
      }
      recompute_open_deals_base: {
        Args: { p_tenant_id?: string }
        Returns: number
      }
      reconcile_pending_invitation: {
        Args: { p_user_id: string }
        Returns: {
          action_taken: string
          member_role: string
          organization_id: string
          organization_name: string
          success: boolean
        }[]
      }
      record_candidate_job_change: {
        Args: {
          p_actor: string
          p_candidate_id: string
          p_kind: string
          p_new_company: string
          p_new_title: string
          p_old_company: string
          p_old_title: string
          p_source: string
        }
        Returns: undefined
      }
      record_dossier_decision: {
        Args: {
          _decision: string
          _note?: string
          _reasons?: string[]
          _token: string
          _user_agent?: string
        }
        Returns: Json
      }
      record_dossier_view: { Args: { _token: string }; Returns: undefined }
      record_pipeline_decision: {
        Args: {
          _association_id: string
          _decision: string
          _note?: string
          _reasons?: string[]
          _token: string
          _user_agent?: string
        }
        Returns: Json
      }
      resequence_posting_fields_for_library_order: {
        Args: { p_posting_id: string }
        Returns: undefined
      }
      reset_job_pipeline_share_token: {
        Args: { _share_id: string }
        Returns: string
      }
      resolve_client_verdict: {
        Args: { _association_id: string; _by?: string }
        Returns: undefined
      }
      resolve_org_context: {
        Args: Record<PropertyKey, never>
        Returns: {
          organization_id: string
          role: string
          user_type: string
        }[]
      }
      retire_global_job_stage: {
        Args: { p_stage_id: string }
        Returns: undefined
      }
      retire_tenant_job_stage: {
        Args: { p_stage_id: string }
        Returns: undefined
      }
      safe_delete_user: {
        Args: { target_user_id: string }
        Returns: {
          affected_tables: Json
          message: string
          success: boolean
        }[]
      }
      salary_per_month: {
        Args: { p_amount: number; p_currency: string; p_period: string }
        Returns: number
      }
      salary_period_guess: {
        Args: { p_amount: number; p_currency: string; p_tenant: string }
        Returns: string
      }
      sales_attribution_updated: {
        Args: { _attribution: Json; _deal_id: string; _tenant_id: string }
        Returns: Json
      }
      sales_commission_adjustment_upsert: {
        Args: { payload: Json }
        Returns: Json
      }
      sales_commission_payout_upsert: { Args: { payload: Json }; Returns: Json }
      sales_company_upsert: { Args: { payload: Json }; Returns: Json }
      sales_deal_won: { Args: { _p: Json; _tenant_id: string }; Returns: Json }
      sales_earnings_upsert: { Args: { payload: Json }; Returns: Json }
      sales_lead_earning_upsert: { Args: { payload: Json }; Returns: Json }
      sales_line_updated: {
        Args: {
          _fee: number
          _hires: number
          _line_id: string
          _tenant_id: string
        }
        Returns: Json
      }
      same_company: { Args: { a: string; b: string }; Returns: boolean }
      scheduled_email_activity_sync: {
        Args: {
          se: Omit<
            Database["public"]["Tables"]["scheduled_emails"]["Row"],
            Database["public"]["Tables"]["scheduled_emails"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      scheduled_email_activity_title: {
        Args: { p_state: string; p_type: string }
        Returns: string
      }
      scheduled_email_can_act: {
        Args: { p_job_id: string; p_tenant_id: string }
        Returns: boolean
      }
      scheduled_email_cancel: { Args: { p_id: string }; Returns: undefined }
      scheduled_email_uncancel: { Args: { p_id: string }; Returns: string }
      search_candidates: {
        Args: {
          p_cities?: string[]
          p_companies?: string[]
          p_countries?: string[]
          p_keywords?: string[]
          p_limit?: number
          p_seniorities?: string[]
          p_tenant: string
          p_titles?: string[]
        }
        Returns: {
          candidate_id: string
          matched: string[]
          score: number
        }[]
      }
      search_standard_terms: {
        Args: { p_limit?: number; p_query: string; p_table: string }
        Returns: {
          canonical: string
          category: string
          match_type: string
        }[]
      }
      should_stop_automation: {
        Args: { p_jca_id: string; p_job_id: string }
        Returns: boolean
      }
      sign_attach_render: {
        Args: {
          _blocks: Json
          _page_count: number
          _page_sizes: Json
          _sha256: string
          _size_bytes: number
          _storage_path: string
          _written_id: string
        }
        Returns: string
      }
      sign_can_edit_envelope: {
        Args: { _envelope_id: string }
        Returns: boolean
      }
      sign_can_edit_template: {
        Args: { _template_id: string }
        Returns: boolean
      }
      sign_can_manage_envelope: {
        Args: { _envelope_id: string }
        Returns: boolean
      }
      sign_can_send: {
        Args: {
          _job_id: string
          _kind: Database["public"]["Enums"]["sign_kind"]
          _tenant_id: string
        }
        Returns: boolean
      }
      sign_can_view_envelope: {
        Args: { _envelope_id: string }
        Returns: boolean
      }
      sign_can_view_template: {
        Args: { _template_id: string }
        Returns: boolean
      }
      sign_claim_due: {
        Args: { _limit?: number }
        Returns: {
          envelope_id: string
        }[]
      }
      sign_claim_invite: {
        Args: {
          _expires_at: string
          _recipient_id: string
          _token_hash: string
        }
        Returns: boolean
      }
      sign_correct: {
        Args: { _envelope_id: string; _expires_at?: string; _people: Json }
        Returns: number
      }
      sign_expire_due: {
        Args: { _limit?: number }
        Returns: {
          envelope_id: string
        }[]
      }
      sign_expiring_claim: {
        Args: { _limit?: number }
        Returns: {
          envelope_id: string
        }[]
      }
      sign_fmt_amount: { Args: { _v: string }; Returns: string }
      sign_fmt_date: { Args: { _v: string }; Returns: string }
      sign_format: {
        Args: { _cfg: Json; _format: string; _raw: string; _type: string }
        Returns: string
      }
      sign_is_admin: { Args: { _tenant_id: string }; Returns: boolean }
      sign_is_turn: { Args: { _recipient_id: string }; Returns: boolean }
      sign_log: {
        Args: {
          _detail?: Json
          _envelope_id: string
          _key?: boolean
          _kind: string
          _label: string
        }
        Returns: undefined
      }
      sign_mark_delivered: {
        Args: { _count: number; _envelope_id: string }
        Returns: undefined
      }
      sign_my_email: { Args: Record<PropertyKey, never>; Returns: string }
      sign_new_public_id: { Args: Record<PropertyKey, never>; Returns: string }
      sign_num_words: { Args: { _n: number }; Returns: string }
      sign_offer_display: {
        Args: { _cfg: Json; _field_id: string; _raw: string; _type: string }
        Returns: string
      }
      sign_offer_fingerprint: {
        Args: { _offer_id: string; _template_id: string }
        Returns: string
      }
      sign_offer_values: { Args: { _offer_id: string }; Returns: Json }
      sign_optional_keys: {
        Args: { _form_id: string; _template_id: string }
        Returns: string[]
      }
      sign_pending_invites: {
        Args: { _limit?: number }
        Returns: {
          envelope_id: string
          recipient_id: string
        }[]
      }
      sign_pref: {
        Args: { _email: string; _event: string; _tenant_id: string }
        Returns: {
          by_email: boolean
          in_app: boolean
        }[]
      }
      sign_record_values: {
        Args: {
          _job_id: string
          _source_id: string
          _source_type: Database["public"]["Enums"]["sign_source"]
        }
        Returns: Json
      }
      sign_release_invite: {
        Args: { _recipient_id: string }
        Returns: undefined
      }
      sign_remind_request: {
        Args: { _envelope_id: string }
        Returns: {
          recipient_id: string
        }[]
      }
      sign_reminders_due: {
        Args: { _limit?: number }
        Returns: {
          envelope_id: string
          recipient_id: string
        }[]
      }
      sign_render_failed: {
        Args: { _error: string; _written_id: string }
        Returns: undefined
      }
      sign_role_person: {
        Args: {
          _first_open: string
          _r: Omit<
            Database["public"]["Tables"]["sign_recipients"]["Row"],
            Database["public"]["Tables"]["sign_recipients"]["ComputedFields"]
          >
          _rec: Json
        }
        Returns: Json
      }
      sign_rotate_link: {
        Args: { _recipient_id: string; _token_hash: string }
        Returns: boolean
      }
      sign_sales_manage: {
        Args: {
          _action: string
          _actor_email: string
          _actor_name: string
          _envelope_id: string
          _reason: string
          _sales_org_id: string
        }
        Returns: Json
      }
      sign_sales_snapshot: { Args: { _envelope_id: string }; Returns: Json }
      sign_sample_values: {
        Args: { _form_id: string; _uses?: Json }
        Returns: Json
      }
      sign_save_template: { Args: { _t: Json }; Returns: string }
      sign_schedule: {
        Args: { _at: string; _envelope_id: string }
        Returns: undefined
      }
      sign_seal_claim: {
        Args: { _envelope_id?: string; _limit?: number }
        Returns: string[]
      }
      sign_seal_done: {
        Args: {
          _certificate_path: string
          _detail?: Json
          _envelope_id: string
          _sealed_path: string
          _sha256: string
        }
        Returns: undefined
      }
      sign_seal_failed: {
        Args: { _envelope_id: string; _error: string }
        Returns: number
      }
      sign_seal_identity: {
        Args: Record<PropertyKey, never>
        Returns: {
          cert_pem: string
          key_pem: string
        }[]
      }
      sign_seal_identity_save: {
        Args: { _cert_pem: string; _key_pem: string }
        Returns: boolean
      }
      sign_seal_retry: { Args: { _envelope_id: string }; Returns: undefined }
      sign_send: {
        Args: {
          _body?: string
          _job_id: string
          _people: Json
          _send_at?: string
          _source_id: string
          _source_type: Database["public"]["Enums"]["sign_source"]
          _subject?: string
          _template_id: string
        }
        Returns: string
      }
      sign_send_now: { Args: { _envelope_id: string }; Returns: undefined }
      sign_send_preview: {
        Args: {
          _job_id?: string
          _source_id: string
          _source_type: Database["public"]["Enums"]["sign_source"]
          _template_id: string
        }
        Returns: Json
      }
      sign_send_sales: {
        Args: {
          _body?: string
          _company_id: string
          _deal_id: string
          _label: string
          _people: Json
          _sales_org_id: string
          _send_at?: string
          _sender_email: string
          _sender_name: string
          _sender_sales_user_id: string
          _subject?: string
          _template_id: string
          _values: Json
        }
        Returns: string
      }
      sign_set_draft_removed: {
        Args: { _envelope_id: string; _removed: boolean }
        Returns: undefined
      }
      sign_set_require_code: {
        Args: { _envelope_id: string; _on: boolean }
        Returns: boolean
      }
      sign_signer_decline: {
        Args: {
          _ip: unknown
          _reason: string
          _recipient_id: string
          _ua: string
        }
        Returns: undefined
      }
      sign_signer_submit: {
        Args: {
          _ip: unknown
          _recipient_id: string
          _signature: Json
          _ua: string
          _values: Json
        }
        Returns: Json
      }
      sign_tag_label: { Args: { _key: string }; Returns: string }
      sign_template_keys: {
        Args: { _template_id: string }
        Returns: {
          key: string
          needed: boolean
        }[]
      }
      sign_template_set_require_code: {
        Args: { _on: boolean; _template_id: string }
        Returns: boolean
      }
      sign_template_set_single_use: {
        Args: { _template_id: string }
        Returns: undefined
      }
      sign_template_uses: { Args: { _template_id: string }; Returns: Json }
      sign_undo_send: { Args: { _envelope_id: string }; Returns: boolean }
      sign_unschedule: { Args: { _envelope_id: string }; Returns: undefined }
      sign_value_variant: {
        Args: { _format: string; _key: string; _rec: Json }
        Returns: string
      }
      sign_variants: { Args: { _rec: Json; _uses: Json }; Returns: Json }
      sign_void: {
        Args: { _envelope_id: string; _reason: string }
        Returns: {
          recipient_id: string
        }[]
      }
      sign_written_nodes: {
        Args: { _content: Json }
        Returns: {
          conditional: boolean
          node: Json
        }[]
      }
      skill_priorities_valid: { Args: { p: Json }; Returns: boolean }
      slack_automation_history: {
        Args: { _automation: string; _limit?: number }
        Returns: Json
      }
      slack_automations_list: {
        Args: { _job?: string; _tenant: string }
        Returns: {
          can_edit: boolean
          created_by_name: string
          destinations: Json
          event: string
          filters: Json
          id: string
          is_active: boolean
          job_id: string
          job_title: string
          last_error: string
          last_error_at: string
          last_sent_at: string
          message: string
          name: string
          preset: string
          updated_at: string
        }[]
      }
      slack_birthdays: { Args: Record<PropertyKey, never>; Returns: number }
      slack_can_change: { Args: { _automation: string }; Returns: boolean }
      slack_check_destinations: { Args: { _d: Json }; Returns: boolean }
      slack_check_edit: {
        Args: { _event: string; _job: string; _tenant: string }
        Returns: boolean
      }
      slack_check_filters: { Args: { _f: Json }; Returns: boolean }
      slack_connection_broken: {
        Args: { _detail: string; _tenant: string }
        Returns: undefined
      }
      slack_connection_remove: {
        Args: { _tenant: string; _user: string }
        Returns: undefined
      }
      slack_connection_save: {
        Args: { _team: Json; _tenant: string; _token: string; _user: string }
        Returns: string
      }
      slack_connection_token: { Args: { _tenant: string }; Returns: Json }
      slack_deliveries_claim: { Args: { _limit?: number }; Returns: Json }
      slack_delivery_finish: {
        Args: {
          _error?: string
          _id: string
          _ok: boolean
          _results?: Json
          _retry?: boolean
        }
        Returns: undefined
      }
      slack_delivery_trigger: { Args: { _key: string }; Returns: string }
      slack_due_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      slack_emit: {
        Args: { _ctx: Json; _event: string; _key: string; _tenant: string }
        Returns: undefined
      }
      slack_event_known: { Args: { _event: string }; Returns: boolean }
      slack_filter_ok: {
        Args: { _filters: Json; _key: string; _value: string }
        Returns: boolean
      }
      slack_is_admin: { Args: { _tenant: string }; Returns: boolean }
      slack_is_member: { Args: { _tenant: string }; Returns: boolean }
      slack_kick: { Args: Record<PropertyKey, never>; Returns: undefined }
      slack_message_context: { Args: { _ctx: Json }; Returns: Json }
      slack_person: { Args: { _user: string }; Returns: Json }
      slack_profile_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      slack_queue_due: { Args: { _events: string[] }; Returns: number }
      slack_reminders_waiting: {
        Args: { _automation: string }
        Returns: {
          w_context: Json
          w_match: Json
          w_started: string
          w_subject: string
        }[]
      }
      slack_retry_delivery: { Args: { _delivery: string }; Returns: undefined }
      slack_save_automation: {
        Args: {
          _destinations: Json
          _event: string
          _filters: Json
          _id: string
          _is_active?: boolean
          _job: string
          _message: string
          _name: string
          _preset?: string
          _tenant: string
        }
        Returns: string
      }
      slack_scorecard_owed: {
        Args: { _assoc: string; _stage: string; _user: string }
        Returns: boolean
      }
      slack_scorecard_requested: {
        Args: {
          _association: string
          _by: string
          _stage: string
          _users: string[]
        }
        Returns: number
      }
      slack_send_now: {
        Args: { _automation: string; _dry?: boolean }
        Returns: Json
      }
      slack_set_automation: {
        Args: { _active?: boolean; _id: string; _removed?: boolean }
        Returns: undefined
      }
      slack_status: { Args: { _tenant: string }; Returns: Json }
      slack_token_key: { Args: Record<PropertyKey, never>; Returns: string }
      soft_delete_job_stage: {
        Args: { stage_id_param: string }
        Returns: undefined
      }
      soft_delete_record: {
        Args: { record_id: string; table_name: string }
        Returns: Json
      }
      sourcing_checks_can_read: {
        Args: { p_job: string; p_tenant: string; p_user: string }
        Returns: boolean
      }
      sourcing_criteria_can_edit: {
        Args: { p_job: string; p_tenant: string }
        Returns: boolean
      }
      sourcing_criteria_can_read: {
        Args: { p_job: string; p_tenant: string }
        Returns: boolean
      }
      sourcing_criteria_for: {
        Args: { p_job?: string }
        Returns: {
          active: boolean
          applies: boolean
          body: string
          can_edit: boolean
          id: string
          level: string
          origin: string
          position: number
          scope: string
          updated_at: string
        }[]
      }
      sourcing_criterion_remove: {
        Args: { p_id: string; p_removed?: boolean }
        Returns: undefined
      }
      sourcing_criterion_restore: { Args: { p_id: string }; Returns: undefined }
      sourcing_criterion_save: {
        Args: {
          p_active?: boolean
          p_body: string
          p_id: string
          p_job: string
          p_level?: string
          p_origin?: string
          p_position?: number
        }
        Returns: string
      }
      sourcing_criterion_skip: {
        Args: { p_id: string; p_job: string; p_skip?: boolean }
        Returns: undefined
      }
      stage_is_home_task: { Args: { _jhs: string }; Returns: boolean }
      sync_all_postings_field_order: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      sync_job_candidates_to_independent: {
        Args: Record<PropertyKey, never>
        Returns: {
          details: Json
          skipped_count: number
          synced_count: number
        }[]
      }
      sync_job_target_fill_date: {
        Args: { _job_id: string }
        Returns: undefined
      }
      tax_id_check: { Args: { _rule: string; _v: string }; Returns: boolean }
      tax_id_normal: { Args: { _v: string }; Returns: string }
      test_get_user_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      unmark_hired: { Args: { p_application_id: string }; Returns: undefined }
      update_feature_flag: {
        Args: { flag_name_param: string; is_active_param: boolean }
        Returns: boolean
      }
      user_can_manage_org_members: {
        Args: { org_id_param: string }
        Returns: boolean
      }
      user_can_see_candidate: {
        Args: { _candidate_id: string; _user_id: string }
        Returns: boolean
      }
      user_deletion_blockers: {
        Args: { p_user_id: string }
        Returns: {
          column_name: string
          row_count: number
          table_name: string
        }[]
      }
      user_has_active_tenant_membership: {
        Args: { tenant_id_param: string }
        Returns: boolean
      }
      user_has_org_hierarchy_access: {
        Args: { target_org_id: string }
        Returns: boolean
      }
      user_has_tenant_access: {
        Args: { check_tenant_id: string }
        Returns: boolean
      }
      user_is_crm_admin_in_tenant: {
        Args: { _tenant_id: string }
        Returns: boolean
      }
      user_is_member_of_org_hierarchy: {
        Args: { target_org_id: string }
        Returns: boolean
      }
      user_is_workspace_owner: { Args: { org_id: string }; Returns: boolean }
      user_is_workspace_owner_in_tenant: {
        Args: { tenant_id_param: string }
        Returns: boolean
      }
      validate_invite_token: {
        Args: { token_input: string }
        Returns: {
          error_message: string
          invite_email: string
          is_valid: boolean
          member_id: string
          member_role: string
          organization_id: string
          organization_name: string
        }[]
      }
      whoami: { Args: Record<PropertyKey, never>; Returns: string }
      wwa_memo: { Args: { _tenant_id: string }; Returns: boolean }
    }
    Enums: {
      activity_type:
        | "job_created"
        | "job_updated"
        | "job_published"
        | "job_archived"
        | "member_invited"
        | "member_joined"
        | "job_request_created"
        | "job_request_approved"
        | "job_request_rejected"
        | "candidate_added"
        | "invoice_created"
        | "invoice_paid"
        | "candidate_created"
        | "candidate_updated"
        | "candidate_assigned_to_job"
        | "candidate_stage_changed"
        | "candidate_status_changed"
        | "candidate_note_added"
        | "candidate_email_sent"
        | "candidate_attachment_uploaded"
        | "candidate_profile_updated"
        | "interview_scheduled"
        | "sourcing_project_created"
        | "sourcing_project_updated"
        | "sourcing_project_archived"
        | "scorecard_submitted"
        | "member_activated"
        | "candidate_email_received"
        | "offer_created"
        | "offer_updated"
        | "approval_requested"
        | "approval_approved"
        | "approval_declined"
        | "approval_recalled"
        | "offer_document_generated"
        | "offer_sent"
        | "candidate_applied"
        | "interview_cancelled"
        | "interview_rescheduled"
        | "candidate_email_automated"
        | "automation_triggered"
        | "automation_skipped"
        | "sequence_enrolled"
        | "sequence_completed"
        | "client_dossier_viewed"
        | "client_dossier_decision"
        | "candidate_job_changed"
        | "approval_completed"
        | "agreement_sent"
        | "agreement_opened"
        | "agreement_signed"
        | "agreement_completed"
        | "agreement_declined"
        | "agreement_voided"
        | "agreement_expired"
        | "agreement_reminded"
        | "candidate_email_scheduled"
        | "linkedin_outreach"
      application_field_source: "library" | "custom"
      automation_action:
        | "email"
        | "sequence"
        | "chat"
        | "scheduling"
        | "documents"
        | "notify"
        | "task"
        | "scorecard"
        | "assign"
        | "move"
        | "reject"
        | "tag"
        | "pool"
        | "reference"
        | "webhook"
      automation_trigger:
        | "enter"
        | "exit"
        | "idle"
        | "noreply"
        | "replied"
        | "scheduled"
        | "completed"
        | "scorecard"
        | "allscorecards"
        | "rejected"
      automation_type: "single_email" | "email_sequence"
      candidate_list_access: "view" | "comment" | "comment_score"
      candidate_list_reviewer_status: "pending" | "active" | "removed"
      contract_status_enum:
        | "active"
        | "pending"
        | "expired"
        | "terminated"
        | "suspended"
      contract_type_enum:
        | "permanent"
        | "temporary"
        | "freelance"
        | "fixed_term"
        | "seasonal"
      contractor_payment_type_enum: "fixed_rate" | "hourly_rate" | "per_project"
      conversation_status: "draft" | "active"
      deal_payment_status: "paid" | "due"
      delay_unit: "days" | "weeks"
      eeo_disability_status: "yes" | "no" | "decline"
      eeo_gender: "male" | "female" | "non_binary" | "other" | "decline"
      eeo_race_ethnicity:
        | "hispanic_latino"
        | "white"
        | "black_african_american"
        | "native_hawaiian_pacific_islander"
        | "asian"
        | "american_indian_alaska_native"
        | "two_or_more"
        | "decline"
      eeo_veteran_status:
        | "not_veteran"
        | "protected_veteran"
        | "veteran_not_protected"
        | "decline"
      email_send_to: "candidate" | "hiring_team" | "interviewers" | "custom"
      employment_duration_enum: "indefinite" | "definite"
      employment_type_enum:
        | "full_time"
        | "part_time"
        | "temporary"
        | "internship"
      field_type:
        | "text"
        | "number"
        | "email"
        | "textarea"
        | "select"
        | "checkbox"
        | "date"
        | "file"
        | "url"
        | "checkbox_group"
        | "salary"
        | "location"
        | "phone"
        | "recruiter"
        | "employment_type"
        | "work_location"
        | "linkedin"
        | "score"
        | "audio"
        | "video"
        | "department"
        | "client"
      interview_answer_type:
        | "text"
        | "yes_no"
        | "single_select"
        | "multi_select"
        | "salary_expectations"
        | "score_1_5"
      job_assignment_role:
        | "recruiter"
        | "hiring_manager"
        | "interviewer"
        | "sourcer"
      job_employment_type:
        | "full_time"
        | "part_time"
        | "contract"
        | "internship"
        | "temporary"
        | "vendor"
      job_priority: "critical" | "high" | "standard" | "low"
      job_status: "draft" | "open" | "closed" | "archived"
      job_work_mode: "remote" | "hybrid" | "onsite"
      notification_category:
        | "mention"
        | "application_batch"
        | "scorecard_submitted"
        | "interview_event"
        | "offer_event"
        | "posting_status"
        | "daily_digest"
        | "chat_message"
        | "talent_pool"
        | "candidate_update"
        | "sign"
        | "account"
        | "team"
        | "candidate_reply"
      org_kind_enum: "tenant" | "client" | "department" | "root"
      payment_frequency_enum: "bi_monthly" | "monthly" | "custom"
      payment_period_enum:
        | "annual"
        | "monthly"
        | "semimonthly"
        | "biweekly"
        | "weekly"
        | "daily"
        | "hourly"
      queue_status: "pending" | "sent" | "failed" | "cancelled"
      referee_source: "candidate" | "recruiter_logged"
      referee_status:
        | "pending"
        | "invited"
        | "opened"
        | "in_progress"
        | "submitted"
        | "declined"
        | "bounced"
        | "on_hold"
        | "logged"
        | "cancelled"
      reference_answer_type:
        | "short_text"
        | "long_text"
        | "single_select"
        | "multi_select"
        | "yes_no"
        | "rating_1_5"
        | "section_header"
        | "employment_verification"
        | "would_rehire"
        | "recommendation_score"
        | "number"
        | "date"
        | "date_range"
      reference_request_state:
        | "draft"
        | "candidate"
        | "referees"
        | "partial"
        | "complete"
        | "attention"
        | "expired"
        | "cancelled"
      reference_template_scope: "default" | "client" | "personalised"
      rejection_category: "recruiter_rejected" | "candidate_declined"
      score_rating:
        | "definitely_no"
        | "no"
        | "yes"
        | "strong_yes"
        | "strong_no"
        | "lean_no"
        | "lean_yes"
      seniority_level_enum:
        | "entry"
        | "junior"
        | "mid"
        | "senior"
        | "lead"
        | "principal"
        | "director"
        | "vp"
        | "c_level"
      sign_kind: "customer" | "candidate" | "member" | "standalone"
      sign_recipient_role: "signer" | "approver" | "cc"
      sign_recipient_status:
        | "waiting"
        | "sent"
        | "viewed"
        | "signed"
        | "approved"
        | "declined"
      sign_source:
        | "deal"
        | "company"
        | "ats_offer"
        | "candidate"
        | "member"
        | "standalone"
      sign_status:
        | "draft"
        | "scheduled"
        | "queued"
        | "sent"
        | "completed"
        | "declined"
        | "voided"
        | "expired"
        | "cancelled"
      stage_type_enum:
        | "application"
        | "screening"
        | "interview"
        | "assessment"
        | "reference_check"
        | "offer"
        | "onboarding"
        | "custom"
        | "application_review"
      system_role: "admin" | "member" | "sales"
      trigger_event_type: "on_stage_enter" | "on_stage_exit"
      user_type_enum:
        | "platform_admin"
        | "workspace_owner"
        | "member"
        | "guest"
        | "external"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      activity_type: [
        "job_created",
        "job_updated",
        "job_published",
        "job_archived",
        "member_invited",
        "member_joined",
        "job_request_created",
        "job_request_approved",
        "job_request_rejected",
        "candidate_added",
        "invoice_created",
        "invoice_paid",
        "candidate_created",
        "candidate_updated",
        "candidate_assigned_to_job",
        "candidate_stage_changed",
        "candidate_status_changed",
        "candidate_note_added",
        "candidate_email_sent",
        "candidate_attachment_uploaded",
        "candidate_profile_updated",
        "interview_scheduled",
        "sourcing_project_created",
        "sourcing_project_updated",
        "sourcing_project_archived",
        "scorecard_submitted",
        "member_activated",
        "candidate_email_received",
        "offer_created",
        "offer_updated",
        "approval_requested",
        "approval_approved",
        "approval_declined",
        "approval_recalled",
        "offer_document_generated",
        "offer_sent",
        "candidate_applied",
        "interview_cancelled",
        "interview_rescheduled",
        "candidate_email_automated",
        "automation_triggered",
        "automation_skipped",
        "sequence_enrolled",
        "sequence_completed",
        "client_dossier_viewed",
        "client_dossier_decision",
        "candidate_job_changed",
        "approval_completed",
        "agreement_sent",
        "agreement_opened",
        "agreement_signed",
        "agreement_completed",
        "agreement_declined",
        "agreement_voided",
        "agreement_expired",
        "agreement_reminded",
        "candidate_email_scheduled",
        "linkedin_outreach",
      ],
      application_field_source: ["library", "custom"],
      automation_action: [
        "email",
        "sequence",
        "chat",
        "scheduling",
        "documents",
        "notify",
        "task",
        "scorecard",
        "assign",
        "move",
        "reject",
        "tag",
        "pool",
        "reference",
        "webhook",
      ],
      automation_trigger: [
        "enter",
        "exit",
        "idle",
        "noreply",
        "replied",
        "scheduled",
        "completed",
        "scorecard",
        "allscorecards",
        "rejected",
      ],
      automation_type: ["single_email", "email_sequence"],
      candidate_list_access: ["view", "comment", "comment_score"],
      candidate_list_reviewer_status: ["pending", "active", "removed"],
      contract_status_enum: [
        "active",
        "pending",
        "expired",
        "terminated",
        "suspended",
      ],
      contract_type_enum: [
        "permanent",
        "temporary",
        "freelance",
        "fixed_term",
        "seasonal",
      ],
      contractor_payment_type_enum: [
        "fixed_rate",
        "hourly_rate",
        "per_project",
      ],
      conversation_status: ["draft", "active"],
      deal_payment_status: ["paid", "due"],
      delay_unit: ["days", "weeks"],
      eeo_disability_status: ["yes", "no", "decline"],
      eeo_gender: ["male", "female", "non_binary", "other", "decline"],
      eeo_race_ethnicity: [
        "hispanic_latino",
        "white",
        "black_african_american",
        "native_hawaiian_pacific_islander",
        "asian",
        "american_indian_alaska_native",
        "two_or_more",
        "decline",
      ],
      eeo_veteran_status: [
        "not_veteran",
        "protected_veteran",
        "veteran_not_protected",
        "decline",
      ],
      email_send_to: ["candidate", "hiring_team", "interviewers", "custom"],
      employment_duration_enum: ["indefinite", "definite"],
      employment_type_enum: [
        "full_time",
        "part_time",
        "temporary",
        "internship",
      ],
      field_type: [
        "text",
        "number",
        "email",
        "textarea",
        "select",
        "checkbox",
        "date",
        "file",
        "url",
        "checkbox_group",
        "salary",
        "location",
        "phone",
        "recruiter",
        "employment_type",
        "work_location",
        "linkedin",
        "score",
        "audio",
        "video",
        "department",
        "client",
      ],
      interview_answer_type: [
        "text",
        "yes_no",
        "single_select",
        "multi_select",
        "salary_expectations",
        "score_1_5",
      ],
      job_assignment_role: [
        "recruiter",
        "hiring_manager",
        "interviewer",
        "sourcer",
      ],
      job_employment_type: [
        "full_time",
        "part_time",
        "contract",
        "internship",
        "temporary",
        "vendor",
      ],
      job_priority: ["critical", "high", "standard", "low"],
      job_status: ["draft", "open", "closed", "archived"],
      job_work_mode: ["remote", "hybrid", "onsite"],
      notification_category: [
        "mention",
        "application_batch",
        "scorecard_submitted",
        "interview_event",
        "offer_event",
        "posting_status",
        "daily_digest",
        "chat_message",
        "talent_pool",
        "candidate_update",
        "sign",
        "account",
        "team",
        "candidate_reply",
      ],
      org_kind_enum: ["tenant", "client", "department", "root"],
      payment_frequency_enum: ["bi_monthly", "monthly", "custom"],
      payment_period_enum: [
        "annual",
        "monthly",
        "semimonthly",
        "biweekly",
        "weekly",
        "daily",
        "hourly",
      ],
      queue_status: ["pending", "sent", "failed", "cancelled"],
      referee_source: ["candidate", "recruiter_logged"],
      referee_status: [
        "pending",
        "invited",
        "opened",
        "in_progress",
        "submitted",
        "declined",
        "bounced",
        "on_hold",
        "logged",
        "cancelled",
      ],
      reference_answer_type: [
        "short_text",
        "long_text",
        "single_select",
        "multi_select",
        "yes_no",
        "rating_1_5",
        "section_header",
        "employment_verification",
        "would_rehire",
        "recommendation_score",
        "number",
        "date",
        "date_range",
      ],
      reference_request_state: [
        "draft",
        "candidate",
        "referees",
        "partial",
        "complete",
        "attention",
        "expired",
        "cancelled",
      ],
      reference_template_scope: ["default", "client", "personalised"],
      rejection_category: ["recruiter_rejected", "candidate_declined"],
      score_rating: [
        "definitely_no",
        "no",
        "yes",
        "strong_yes",
        "strong_no",
        "lean_no",
        "lean_yes",
      ],
      seniority_level_enum: [
        "entry",
        "junior",
        "mid",
        "senior",
        "lead",
        "principal",
        "director",
        "vp",
        "c_level",
      ],
      sign_kind: ["customer", "candidate", "member", "standalone"],
      sign_recipient_role: ["signer", "approver", "cc"],
      sign_recipient_status: [
        "waiting",
        "sent",
        "viewed",
        "signed",
        "approved",
        "declined",
      ],
      sign_source: [
        "deal",
        "company",
        "ats_offer",
        "candidate",
        "member",
        "standalone",
      ],
      sign_status: [
        "draft",
        "scheduled",
        "queued",
        "sent",
        "completed",
        "declined",
        "voided",
        "expired",
        "cancelled",
      ],
      stage_type_enum: [
        "application",
        "screening",
        "interview",
        "assessment",
        "reference_check",
        "offer",
        "onboarding",
        "custom",
        "application_review",
      ],
      system_role: ["admin", "member", "sales"],
      trigger_event_type: ["on_stage_enter", "on_stage_exit"],
      user_type_enum: [
        "platform_admin",
        "workspace_owner",
        "member",
        "guest",
        "external",
      ],
    },
  },
} as const
