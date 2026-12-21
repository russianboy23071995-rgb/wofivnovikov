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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      angebote: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          offer_number: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          offer_number?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          offer_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      auftraege: {
        Row: {
          address: string
          closed_at: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          invoice: NonNullable<Json>
          invoice_assigned_at: string | null
          invoice_number: string | null
          living_area: number
          object_name: string
          order_type: string
          room_count: number
          status: string
          updated_at: string
          usable_area: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          closed_at?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          invoice?: NonNullable<Json>
          invoice_assigned_at?: string | null
          invoice_number?: string | null
          living_area?: number
          object_name?: string
          order_type?: string
          room_count?: number
          status?: string
          updated_at?: string
          usable_area?: number
          user_id?: string
        }
        Update: {
          address?: string
          closed_at?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          invoice?: NonNullable<Json>
          invoice_assigned_at?: string | null
          invoice_number?: string | null
          living_area?: number
          object_name?: string
          order_type?: string
          room_count?: number
          status?: string
          updated_at?: string
          usable_area?: number
          user_id?: string
        }
        Relationships: []
      }
      invoice_counters: {
        Row: {
          last_number: number
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          user_id: string
          year: number
        }
        Update: {
          last_number?: number
          user_id?: string
          year?: number
        }
        Relationships: []
      }
      fahrten: {
        Row: {
          auftrag_id: string | null
          created_at: string
          destination: string
          id: string
          km: number
          note: string
          odometer_end: number | null
          odometer_start: number | null
          purpose: string
          start_address: string
          trip_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auftrag_id?: string | null
          created_at?: string
          destination?: string
          id?: string
          km?: number
          note?: string
          odometer_end?: number | null
          odometer_start?: number | null
          purpose?: string
          start_address?: string
          trip_date?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          auftrag_id?: string | null
          created_at?: string
          destination?: string
          id?: string
          km?: number
          note?: string
          odometer_end?: number | null
          odometer_start?: number | null
          purpose?: string
          start_address?: string
          trip_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fahrten_auftrag_id_fkey"
            columns: ["auftrag_id"]
            isOneToOne: false
            referencedRelation: "auftraege"
            referencedColumns: ["id"]
          },
        ]
      }
      leistungen: {
        Row: {
          created_at: string
          id: string
          kind: string
          quantity: number
          title: string
          unit: string
          unit_price: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          quantity?: number
          title?: string
          unit?: string
          unit_price?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          quantity?: number
          title?: string
          unit?: string
          unit_price?: number
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          deduction_factors: NonNullable<Json>
          deduction_names: string[]
          km_rate: number
          trip_start_address: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          deduction_factors?: NonNullable<Json>
          deduction_names?: string[]
          km_rate?: number
          trip_start_address?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          deduction_factors?: NonNullable<Json>
          deduction_names?: string[]
          km_rate?: number
          trip_start_address?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_invoice_number: { Args: { _auftrag_id: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
