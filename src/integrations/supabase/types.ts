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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          barber_id: string
          barbershop_id: string
          client_id: string
          client_name: string | null
          code: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          notes: string | null
          price_cents: number
          public_token: string
          service_id: string
          service_name: string | null
          source: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
          _can_manage_appointment: boolean | null
        }
        ComputedFields: "_can_manage_appointment"
        Insert: {
          barber_id: string
          barbershop_id: string
          client_id: string
          client_name?: string | null
          code?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          notes?: string | null
          price_cents: number
          public_token?: string
          service_id: string
          service_name?: string | null
          source?: string
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          barber_id?: string
          barbershop_id?: string
          client_id?: string
          client_name?: string | null
          code?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          notes?: string | null
          price_cents?: number
          public_token?: string
          service_id?: string
          service_name?: string | null
          source?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      barber_availability: {
        Row: {
          barbershop_id: string
          break_end: string | null
          break_start: string | null
          end_time: string
          id: string
          membership_id: string
          start_time: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          break_end?: string | null
          break_start?: string | null
          end_time: string
          id?: string
          membership_id: string
          start_time: string
          weekday: number
        }
        Update: {
          barbershop_id?: string
          break_end?: string | null
          break_start?: string | null
          end_time?: string
          id?: string
          membership_id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "barber_availability_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_availability_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      barber_date_overrides: {
        Row: {
          barbershop_id: string
          created_at: string
          date: string
          end_time: string
          id: string
          membership_id: string
          note: string | null
          start_time: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          created_at?: string
          date: string
          end_time: string
          id?: string
          membership_id: string
          note?: string | null
          start_time: string
        }
        Update: {
          barbershop_id?: string
          created_at?: string
          date?: string
          end_time?: string
          id?: string
          membership_id?: string
          note?: string | null
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "barber_date_overrides_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_date_overrides_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      barber_services: {
        Row: {
          barbershop_id: string
          membership_id: string
          service_id: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          membership_id: string
          service_id: string
        }
        Update: {
          barbershop_id?: string
          membership_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "barber_services_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_services_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      barber_settings: {
        Row: {
          accepts_bookings: boolean
          barbershop_id: string
          membership_id: string
          slot_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepts_bookings?: boolean
          barbershop_id: string
          membership_id: string
          slot_minutes?: number
          updated_at?: string
        }
        Update: {
          accepts_bookings?: boolean
          barbershop_id?: string
          membership_id?: string
          slot_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "barber_settings_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_settings_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: true
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershop_settings: {
        Row: {
          barbershop_id: string
          cancel_policy_hours: number
          logo_url: string | null
          primary_color: string
          secondary_color: string
          site_content: NonNullable<Json>
          site_draft: Json | null
          site_published_at: string | null
          slot_minutes: number
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          cancel_policy_hours?: number
          logo_url?: string | null
          primary_color?: string
          secondary_color?: string
          site_content?: NonNullable<Json>
          site_draft?: Json | null
          site_published_at?: string | null
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Update: {
          barbershop_id?: string
          cancel_policy_hours?: number
          logo_url?: string | null
          primary_color?: string
          secondary_color?: string
          site_content?: NonNullable<Json>
          site_draft?: Json | null
          site_published_at?: string | null
          slot_minutes?: number
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "barbershop_settings_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: true
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershops: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          plan: string
          slug: string
          status: Database["public"]["Enums"]["shop_status"]
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          plan?: string
          slug: string
          status?: Database["public"]["Enums"]["shop_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          plan?: string
          slug?: string
          status?: Database["public"]["Enums"]["shop_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      business_hours: {
        Row: {
          barbershop_id: string
          closed: boolean
          closes_at: string | null
          id: string
          opens_at: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          closed?: boolean
          closes_at?: string | null
          id?: string
          opens_at?: string | null
          weekday: number
        }
        Update: {
          barbershop_id?: string
          closed?: boolean
          closes_at?: string | null
          id?: string
          opens_at?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "business_hours_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          barbershop_id: string
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          barbershop_id?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rules: {
        Row: {
          barbershop_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["commission_kind"]
          membership_id: string | null
          service_id: string | null
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["commission_kind"]
          membership_id?: string | null
          service_id?: string | null
          updated_at?: string
          value: number
        }
        Update: {
          barbershop_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["commission_kind"]
          membership_id?: string | null
          service_id?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_rules_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commission_rules_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          amount: number | null
          amount_cents: number
          appointment_id: string
          barbershop_id: string
          base_amount: number | null
          cancelled_at: string | null
          created_at: string
          id: string
          income_entry_id: string | null
          membership_id: string
          paid_at: string | null
          payout_entry_id: string | null
          rate: number
          ref_date: string | null
          rule_kind: Database["public"]["Enums"]["commission_kind"] | null
          rule_scope: string | null
          rule_value: number | null
          service_price: number | null
          status: Database["public"]["Enums"]["commission_status"]
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          amount_cents?: number
          appointment_id: string
          barbershop_id: string
          base_amount?: number | null
          cancelled_at?: string | null
          created_at?: string
          id?: string
          income_entry_id?: string | null
          membership_id: string
          paid_at?: string | null
          payout_entry_id?: string | null
          rate?: number
          ref_date?: string | null
          rule_kind?: Database["public"]["Enums"]["commission_kind"] | null
          rule_scope?: string | null
          rule_value?: number | null
          service_price?: number | null
          status?: Database["public"]["Enums"]["commission_status"]
        }
        Update: {
          amount?: number | null
          amount_cents?: number
          appointment_id?: string
          barbershop_id?: string
          base_amount?: number | null
          cancelled_at?: string | null
          created_at?: string
          id?: string
          income_entry_id?: string | null
          membership_id?: string
          paid_at?: string | null
          payout_entry_id?: string | null
          rate?: number
          ref_date?: string | null
          rule_kind?: Database["public"]["Enums"]["commission_kind"] | null
          rule_scope?: string | null
          rule_value?: number | null
          service_price?: number | null
          status?: Database["public"]["Enums"]["commission_status"]
        }
        Relationships: [
          {
            foreignKeyName: "commissions_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_income_entry_id_fkey"
            columns: ["income_entry_id"]
            isOneToOne: false
            referencedRelation: "financial_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_payout_entry_id_fkey"
            columns: ["payout_entry_id"]
            isOneToOne: false
            referencedRelation: "financial_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_categories: {
        Row: {
          active: boolean
          barbershop_id: string
          created_at: string
          id: string
          name: string
          type: Database["public"]["Enums"]["finance_entry_type"]
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          barbershop_id: string
          created_at?: string
          id?: string
          name: string
          type: Database["public"]["Enums"]["finance_entry_type"]
        }
        Update: {
          active?: boolean
          barbershop_id?: string
          created_at?: string
          id?: string
          name?: string
          type?: Database["public"]["Enums"]["finance_entry_type"]
        }
        Relationships: [
          {
            foreignKeyName: "financial_categories_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_entries: {
        Row: {
          amount: number
          appointment_id: string | null
          barbershop_id: string
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string
          entry_date: string
          id: string
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          status: Database["public"]["Enums"]["finance_entry_status"]
          type: Database["public"]["Enums"]["finance_entry_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          appointment_id?: string | null
          barbershop_id: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          entry_date?: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          status?: Database["public"]["Enums"]["finance_entry_status"]
          type: Database["public"]["Enums"]["finance_entry_type"]
          updated_at?: string
        }
        Update: {
          amount?: number
          appointment_id?: string | null
          barbershop_id?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          entry_date?: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          status?: Database["public"]["Enums"]["finance_entry_status"]
          type?: Database["public"]["Enums"]["finance_entry_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_entries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_category_id_barbershop_id_fkey"
            columns: ["category_id", "barbershop_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id", "barbershop_id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          barbershop_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["shop_role"]
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          barbershop_id: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role: Database["public"]["Enums"]["shop_role"]
          token?: string
        }
        Update: {
          accepted_at?: string | null
          barbershop_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["shop_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          active: boolean
          barbershop_id: string
          can_manage_finance: boolean
          commission_rate: number
          created_at: string
          id: string
          role: Database["public"]["Enums"]["shop_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          barbershop_id: string
          can_manage_finance?: boolean
          commission_rate?: number
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["shop_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          barbershop_id?: string
          can_manage_finance?: boolean
          commission_rate?: number
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["shop_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          appointment_id: string
          barbershop_id: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          appointment_id: string
          barbershop_id: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
        }
        Update: {
          amount_cents?: number
          appointment_id?: string
          barbershop_id?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          active: boolean
          barbershop_id: string
          created_at: string
          description: string | null
          duration_min: number | null
          id: string
          name: string
          price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          barbershop_id: string
          created_at?: string
          description?: string | null
          duration_min?: number | null
          id?: string
          name: string
          price_cents: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          barbershop_id?: string
          created_at?: string
          description?: string | null
          duration_min?: number | null
          id?: string
          name?: string
          price_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      time_off: {
        Row: {
          barbershop_id: string
          ends_at: string
          id: string
          membership_id: string
          reason: string | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          ends_at: string
          id?: string
          membership_id: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          barbershop_id?: string
          ends_at?: string
          id?: string
          membership_id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_off_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_off_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _appointment_public_json: { Args: { _id: string }; Returns: Json }
      _can_manage_appointment: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["appointments"]["Row"],
            Database["public"]["Tables"]["appointments"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      _free_slots: {
        Args: {
          _from: string
          _ignore?: string
          _membership: string
          _to: string
        }
        Returns: {
          slot_end: string
          slot_start: string
        }[]
      }
      _sync_commission: { Args: { _appointment: string }; Returns: undefined }
      accept_invitation: { Args: { _token: string }; Returns: string }
      admin_create_barbershop: {
        Args: {
          _address: string
          _email: string
          _name: string
          _owner_id: string
          _phone: string
          _slug: string
          _status: Database["public"]["Enums"]["shop_status"]
          _whatsapp: string
        }
        Returns: string
      }
      admin_find_user: { Args: { _email: string }; Returns: string }
      admin_get_barbershop: { Args: { _id: string }; Returns: Json }
      admin_list_barbershops: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          name: string
          owner_activated: boolean
          owner_email: string
          owner_id: string
          owner_name: string
          slug: string
          status: Database["public"]["Enums"]["shop_status"]
        }[]
      }
      appointment_payment_info: {
        Args: { _appointment: string }
        Returns: Json
      }
      can_manage_finance: { Args: { _shop: string }; Returns: boolean }
      can_manage_shop_folder: { Args: { _folder: string }; Returns: boolean }
      can_read_staff_profile: { Args: { _profile: string }; Returns: boolean }
      claim_platform_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      finance_report: {
        Args: { _from: string; _shop: string; _to: string }
        Returns: Json
      }
      gen_booking_code: { Args: Record<PropertyKey, never>; Returns: string }
      has_shop_role: {
        Args: {
          _role: Database["public"]["Enums"]["shop_role"]
          _shop: string
          _uid: string
        }
        Returns: boolean
      }
      is_member: { Args: { _shop: string; _uid: string }; Returns: boolean }
      is_platform_admin: { Args: { _uid: string }; Returns: boolean }
      is_reserved_slug: { Args: { _slug: string }; Returns: boolean }
      my_finance_report: {
        Args: { _from: string; _shop: string; _to: string }
        Returns: Json
      }
      my_membership_id: { Args: { _shop: string }; Returns: string }
      pay_commissions: {
        Args: {
          _date?: string
          _ids: string[]
          _method: Database["public"]["Enums"]["payment_method"]
          _shop: string
        }
        Returns: string
      }
      platform_has_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      public_appointment: { Args: { _token: string }; Returns: Json }
      public_available_slots: {
        Args: {
          _from: string
          _professional: string
          _slug: string
          _to: string
        }
        Returns: {
          slot_start: string
        }[]
      }
      public_barbershop: { Args: { _slug: string }; Returns: Json }
      public_book_appointment: {
        Args: {
          _name: string
          _phone: string
          _professional: string
          _service: string
          _slug: string
          _starts_at: string
        }
        Returns: Json
      }
      public_booking_options: { Args: { _slug: string }; Returns: Json }
      public_request_cancellation: { Args: { _token: string }; Returns: Json }
      publish_site: { Args: { _shop: string }; Returns: string }
      seed_financial_categories: { Args: { _shop: string }; Returns: undefined }
      service_find_user: { Args: { _email: string }; Returns: string }
      shares_shop: { Args: { _a: string; _b: string }; Returns: boolean }
      shop_folder_is_active: { Args: { _folder: string }; Returns: boolean }
      shop_has_online_booking: { Args: { _shop: string }; Returns: boolean }
      shop_professionals: {
        Args: { _shop: string }
        Returns: {
          accepts_bookings: boolean
          active: boolean
          id: string
          name: string
          role: Database["public"]["Enums"]["shop_role"]
          slot_minutes: number
          user_id: string
        }[]
      }
      shop_team: { Args: { _shop: string }; Returns: Json }
      shop_timezone: { Args: { _shop: string }; Returns: string }
      site_image_paths: { Args: { _c: Json }; Returns: string[] }
      staff_free_slots: {
        Args: { _from: string; _professional: string; _to: string }
        Returns: {
          slot_end: string
          slot_start: string
        }[]
      }
      staff_register_payment: {
        Args: {
          _amount?: number
          _appointment: string
          _date?: string
          _method: Database["public"]["Enums"]["payment_method"]
        }
        Returns: string
      }
      staff_reschedule_appointment: {
        Args: { _id: string; _professional: string; _starts_at: string }
        Returns: undefined
      }
      staff_reverse_payment: {
        Args: { _appointment: string }
        Returns: undefined
      }
      staff_set_appointment_status: {
        Args: {
          _id: string
          _status: Database["public"]["Enums"]["appointment_status"]
        }
        Returns: undefined
      }
    }
    Enums: {
      appointment_status:
        | "scheduled"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
        | "cancel_requested"
      commission_kind: "percent" | "fixed"
      commission_status: "pending" | "paid" | "cancelled"
      finance_entry_status: "pending" | "paid" | "cancelled"
      finance_entry_type: "income" | "expense"
      payment_method: "cash" | "pix" | "credit_card" | "debit_card" | "other"
      shop_role: "owner" | "barber"
      shop_status: "active" | "suspended"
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
      appointment_status: [
        "scheduled",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
        "cancel_requested",
      ],
      commission_kind: ["percent", "fixed"],
      commission_status: ["pending", "paid", "cancelled"],
      finance_entry_status: ["pending", "paid", "cancelled"],
      finance_entry_type: ["income", "expense"],
      payment_method: ["cash", "pix", "credit_card", "debit_card", "other"],
      shop_role: ["owner", "barber"],
      shop_status: ["active", "suspended"],
    },
  },
} as const
