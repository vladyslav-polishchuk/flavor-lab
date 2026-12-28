export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.17'
  }
  public: {
    Tables: {
      cook_logs: {
        Row: {
          cooked_at: string
          created_at: string
          created_by: string | null
          house_id: string
          id: string
          recipe_id: string
        }
        ComputedFields: never
        Insert: {
          cooked_at?: string
          created_at?: string
          created_by?: string | null
          house_id: string
          id?: string
          recipe_id: string
        }
        Update: {
          cooked_at?: string
          created_at?: string
          created_by?: string | null
          house_id?: string
          id?: string
          recipe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'cook_logs_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cook_logs_recipe_id_fkey'
            columns: ['recipe_id']
            isOneToOne: false
            referencedRelation: 'recipes'
            referencedColumns: ['id']
          },
        ]
      }
      house_invites: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          house_id: string
          id: string
          role: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string
          house_id: string
          id?: string
          role: string
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          house_id?: string
          id?: string
          role?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: 'house_invites_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
        ]
      }
      house_members: {
        Row: {
          created_at: string
          email: string | null
          house_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          house_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          house_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'house_members_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
        ]
      }
      houses: {
        Row: {
          created_at: string
          created_by: string
          currency: string
          id: string
          meal_portions: NonNullable<Json>
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          currency?: string
          id?: string
          meal_portions?: NonNullable<Json>
          name?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          currency?: string
          id?: string
          meal_portions?: NonNullable<Json>
          name?: string
        }
        Relationships: []
      }
      ingredients: {
        Row: {
          category: string | null
          created_at: string
          house_id: string
          icon: string | null
          id: string
          name: string
          pack_quantity: number | null
          pack_unit: string | null
          price: number | null
          price_quantity: number
          price_unit: string | null
          serving_quantity: number | null
          serving_unit: string | null
          shelf_life_days: number | null
          snack_kind: string | null
          stock_quantity: number
          stock_unit: string | null
          translations: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          house_id: string
          icon?: string | null
          id?: string
          name: string
          pack_quantity?: number | null
          pack_unit?: string | null
          price?: number | null
          price_quantity?: number
          price_unit?: string | null
          serving_quantity?: number | null
          serving_unit?: string | null
          shelf_life_days?: number | null
          snack_kind?: string | null
          stock_quantity?: number
          stock_unit?: string | null
          translations?: NonNullable<Json>
        }
        Update: {
          category?: string | null
          created_at?: string
          house_id?: string
          icon?: string | null
          id?: string
          name?: string
          pack_quantity?: number | null
          pack_unit?: string | null
          price?: number | null
          price_quantity?: number
          price_unit?: string | null
          serving_quantity?: number | null
          serving_unit?: string | null
          shelf_life_days?: number | null
          snack_kind?: string | null
          stock_quantity?: number
          stock_unit?: string | null
          translations?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: 'ingredients_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ingredients_pack_unit_fkey'
            columns: ['pack_unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
          {
            foreignKeyName: 'ingredients_price_unit_fkey'
            columns: ['price_unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
          {
            foreignKeyName: 'ingredients_serving_unit_fkey'
            columns: ['serving_unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
          {
            foreignKeyName: 'ingredients_stock_unit_fkey'
            columns: ['stock_unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
        ]
      }
      meal_plan_entries: {
        Row: {
          created_at: string
          date: string
          house_id: string
          id: string
          ingredient_id: string | null
          leftover_of: string | null
          meal: string
          portions: number | null
          position: number
          quantity: number | null
          recipe_id: string | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          house_id: string
          id?: string
          ingredient_id?: string | null
          leftover_of?: string | null
          meal: string
          portions?: number | null
          position?: number
          quantity?: number | null
          recipe_id?: string | null
          unit?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          house_id?: string
          id?: string
          ingredient_id?: string | null
          leftover_of?: string | null
          meal?: string
          portions?: number | null
          position?: number
          quantity?: number | null
          recipe_id?: string | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'meal_plan_entries_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meal_plan_entries_ingredient_id_fkey'
            columns: ['ingredient_id']
            isOneToOne: false
            referencedRelation: 'ingredients'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meal_plan_entries_leftover_of_fkey'
            columns: ['leftover_of']
            isOneToOne: false
            referencedRelation: 'meal_plan_entries'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meal_plan_entries_recipe_id_fkey'
            columns: ['recipe_id']
            isOneToOne: false
            referencedRelation: 'recipes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'meal_plan_entries_unit_fkey'
            columns: ['unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
        ]
      }
      recipe_ingredients: {
        Row: {
          id: string
          ingredient_id: string
          quantity: number | null
          recipe_id: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          ingredient_id: string
          quantity?: number | null
          recipe_id: string
          unit?: string | null
        }
        Update: {
          id?: string
          ingredient_id?: string
          quantity?: number | null
          recipe_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'recipe_ingredients_ingredient_id_fkey'
            columns: ['ingredient_id']
            isOneToOne: false
            referencedRelation: 'ingredients'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'recipe_ingredients_recipe_id_fkey'
            columns: ['recipe_id']
            isOneToOne: false
            referencedRelation: 'recipes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'recipe_ingredients_unit_fkey'
            columns: ['unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
        ]
      }
      recipes: {
        Row: {
          cooking_time_minutes: number | null
          created_at: string
          description: string | null
          house_id: string
          id: string
          image_paths: string[]
          instructions: string | null
          reheat_time_minutes: number | null
          servings: number | null
          title: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          cooking_time_minutes?: number | null
          created_at?: string
          description?: string | null
          house_id: string
          id?: string
          image_paths?: string[]
          instructions?: string | null
          reheat_time_minutes?: number | null
          servings?: number | null
          title: string
          video_url?: string | null
        }
        Update: {
          cooking_time_minutes?: number | null
          created_at?: string
          description?: string | null
          house_id?: string
          id?: string
          image_paths?: string[]
          instructions?: string | null
          reheat_time_minutes?: number | null
          servings?: number | null
          title?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'recipes_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
        ]
      }
      shopping_list_items: {
        Row: {
          checked: boolean
          covered: boolean
          created_at: string
          house_id: string
          id: string
          ingredient_id: string
          need_quantity: number | null
          need_unit: string | null
          quantity: number | null
          recipe_ids: string[]
          snack_weeks: string[]
          source: string
          stock_applied: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          checked?: boolean
          covered?: boolean
          created_at?: string
          house_id: string
          id?: string
          ingredient_id: string
          need_quantity?: number | null
          need_unit?: string | null
          quantity?: number | null
          recipe_ids?: string[]
          snack_weeks?: string[]
          source?: string
          stock_applied?: number | null
          unit?: string | null
        }
        Update: {
          checked?: boolean
          covered?: boolean
          created_at?: string
          house_id?: string
          id?: string
          ingredient_id?: string
          need_quantity?: number | null
          need_unit?: string | null
          quantity?: number | null
          recipe_ids?: string[]
          snack_weeks?: string[]
          source?: string
          stock_applied?: number | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'shopping_list_items_house_id_fkey'
            columns: ['house_id']
            isOneToOne: false
            referencedRelation: 'houses'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'shopping_list_items_ingredient_id_fkey'
            columns: ['ingredient_id']
            isOneToOne: false
            referencedRelation: 'ingredients'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'shopping_list_items_need_unit_fkey'
            columns: ['need_unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
          {
            foreignKeyName: 'shopping_list_items_unit_fkey'
            columns: ['unit']
            isOneToOne: false
            referencedRelation: 'units'
            referencedColumns: ['code']
          },
        ]
      }
      units: {
        Row: {
          code: string
          dimension: string
          factor: number
        }
        ComputedFields: never
        Insert: {
          code: string
          dimension: string
          factor: number
        }
        Update: {
          code?: string
          dimension?: string
          factor?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_house_invite: { Args: { _token: string }; Returns: string }
      create_house: { Args: { _name: string }; Returns: string }
      ensure_personal_house: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      is_house_member: { Args: { _house_id: string }; Returns: boolean }
      is_house_owner: { Args: { _house_id: string }; Returns: boolean }
      preview_house_invite: {
        Args: { _token: string }
        Returns: {
          house_name: string
          role: string
          valid: boolean
        }[]
      }
      valid_name_translations: { Args: { t: Json }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
