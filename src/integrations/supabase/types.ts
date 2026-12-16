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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      carton_alert_acks: {
        Row: {
          acknowledged_at: string
          product_id: string
          shortage: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          product_id: string
          shortage: string
          user_id?: string
        }
        Update: {
          acknowledged_at?: string
          product_id?: string
          shortage?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carton_alert_acks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      product_parts: {
        Row: {
          barcode: string | null
          created_at: string
          id: string
          label: string
          position: number
          product_id: string
          shelf_location: string
          stock: number
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          created_at?: string
          id?: string
          label: string
          position: number
          product_id: string
          shelf_location?: string
          stock?: number
        }
        Update: {
          barcode?: string | null
          created_at?: string
          id?: string
          label?: string
          position?: number
          product_id?: string
          shelf_location?: string
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_parts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_units: {
        Row: {
          barcode: string | null
          base_qty: number
          contains_qty: number | null
          contains_unit_id: string | null
          created_at: string
          id: string
          name: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          base_qty?: number
          contains_qty?: number | null
          contains_unit_id?: string | null
          created_at?: string
          id?: string
          name: string
          product_id: string
        }
        Update: {
          barcode?: string | null
          base_qty?: number
          contains_qty?: number | null
          contains_unit_id?: string | null
          created_at?: string
          id?: string
          name?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_units_contains_unit_id_fkey"
            columns: ["contains_unit_id"]
            isOneToOne: false
            referencedRelation: "product_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_units_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          image_path: string | null
          name: string
          reorder_level: number
          shelf_location: string
          sku: string
          stock_base: number
          subcategory: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          name: string
          reorder_level?: number
          shelf_location?: string
          sku: string
          stock_base?: number
          subcategory?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_path?: string | null
          name?: string
          reorder_level?: number
          shelf_location?: string
          sku?: string
          stock_base?: number
          subcategory?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_count_scans: {
        Row: {
          base_quantity: number
          batch_id: string
          count_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          part_id: string | null
          product_id: string
          quantity: number
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          base_quantity: number
          batch_id: string
          count_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          part_id?: string | null
          product_id: string
          quantity: number
          unit_id?: string | null
        }
        Update: {
          base_quantity?: number
          batch_id?: string
          count_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          part_id?: string | null
          product_id?: string
          quantity?: number
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_count_scans_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "stock_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_scans_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "product_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_scans_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_scans_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "product_units"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_counts: {
        Row: {
          completed_at: string | null
          created_by: string | null
          id: string
          name: string
          scanned_only: boolean
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_by?: string | null
          id?: string
          name: string
          scanned_only?: boolean
          started_at?: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
          scanned_only?: boolean
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          base_quantity: number
          created_at: string
          created_by: string | null
          direction: string
          id: string
          note: string
          part_id: string | null
          product_id: string
          quantity: number
          reason: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          base_quantity?: number
          created_at?: string
          created_by?: string | null
          direction: string
          id?: string
          note?: string
          part_id?: string | null
          product_id: string
          quantity: number
          reason?: string
          unit_id: string
        }
        Update: {
          base_quantity?: number
          created_at?: string
          created_by?: string | null
          direction?: string
          id?: string
          note?: string
          part_id?: string | null
          product_id?: string
          quantity?: number
          reason?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "product_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "product_units"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      stock_count_totals: {
        Row: {
          count_id: string | null
          counted: number | null
          part_id: string | null
          product_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_count_scans_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "stock_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_scans_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "product_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_scans_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      complete_stock_count: { Args: { _count_id: string }; Returns: number }
      create_product: {
        Args: {
          _barcode?: string
          _base_unit: string
          _description?: string
          _name: string
          _reorder_level?: number
          _sku: string
        }
        Returns: string
      }
      generate_barcode: { Args: Record<PropertyKey, never>; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          is_admin: boolean
          is_staff: boolean
          joined_at: string
          user_id: string
        }[]
      }
      record_count_scan: {
        Args: { _barcode: string; _count_id: string; _quantity?: number }
        Returns: Json
      }
      set_staff_access: {
        Args: { _allowed: boolean; _user_id: string }
        Returns: undefined
      }
      set_user_role: {
        Args: { _role: string; _user_id: string }
        Returns: undefined
      }
      split_product_into_cartons: {
        Args: { _count: number; _product_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "staff"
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
      app_role: ["admin", "staff"],
    },
  },
} as const
