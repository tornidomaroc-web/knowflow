export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      account_deletion_orphans: {
        Row: {
          email: string | null
          id: string
          occurred_at: string
          reason: string | null
          resolution_note: string | null
          resolved_at: string | null
          stage: string | null
          subscriptions_canceled: number | null
          user_id: string | null
        }
        Insert: {
          email?: string | null
          id?: string
          occurred_at?: string
          reason?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          stage?: string | null
          subscriptions_canceled?: number | null
          user_id?: string | null
        }
        Update: {
          email?: string | null
          id?: string
          occurred_at?: string
          reason?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          stage?: string | null
          subscriptions_canceled?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_consent_events: {
        Row: {
          created_at: string
          detail: string | null
          event: string
          id: string
          source: string
          user_id: string
        }
        Insert: {
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          source: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_spend: {
        Row: {
          at: string
          estimated: boolean
          id: string
          kind: string
          usd: number
          user_id: string
        }
        Insert: {
          at?: string
          estimated?: boolean
          id?: string
          kind: string
          usd: number
          user_id: string
        }
        Update: {
          at?: string
          estimated?: boolean
          id?: string
          kind?: string
          usd?: number
          user_id?: string
        }
        Relationships: []
      }
      apple_subscriptions: {
        Row: {
          created_at: string
          environment: string
          expires_at: string | null
          id: string
          last_notification_uuid: string | null
          last_signed_at: string
          last_transaction_id: string
          original_transaction_id: string
          product_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          environment: string
          expires_at?: string | null
          id?: string
          last_notification_uuid?: string | null
          last_signed_at: string
          last_transaction_id: string
          original_transaction_id: string
          product_id: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          expires_at?: string | null
          id?: string
          last_notification_uuid?: string | null
          last_signed_at?: string
          last_transaction_id?: string
          original_transaction_id?: string
          product_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string | null
          document_id: string
          embedding: string | null
          id: string
          kb_id: string
          page_end: number | null
          page_kind: string | null
          page_start: number | null
          token_count: number | null
        }
        Insert: {
          chunk_index: number
          content: string
          created_at?: string | null
          document_id: string
          embedding?: string | null
          id?: string
          kb_id: string
          page_end?: number | null
          page_kind?: string | null
          page_start?: number | null
          token_count?: number | null
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string | null
          document_id?: string
          embedding?: string | null
          id?: string
          kb_id?: string
          page_end?: number | null
          page_kind?: string | null
          page_start?: number | null
          token_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunks_kb_id_fkey"
            columns: ["kb_id"]
            isOneToOne: false
            referencedRelation: "knowledge_bases"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string | null
          id: string
          kb_id: string
          platform: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          kb_id: string
          platform?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          kb_id?: string
          platform?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_kb_id_fkey"
            columns: ["kb_id"]
            isOneToOne: false
            referencedRelation: "knowledge_bases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          chunk_count: number | null
          created_at: string | null
          embedding_status: string | null
          error_message: string | null
          file_type: string | null
          filename: string
          id: string
          is_sample: boolean
          kb_id: string
          markdown_content: string | null
          pages_no_text: number | null
          pages_total: number | null
          status: string | null
          storage_path: string | null
          summary: string | null
          summary_generated_at: string | null
          summary_is_partial: boolean
          summary_model: string | null
        }
        Insert: {
          chunk_count?: number | null
          created_at?: string | null
          embedding_status?: string | null
          error_message?: string | null
          file_type?: string | null
          filename: string
          id?: string
          is_sample?: boolean
          kb_id: string
          markdown_content?: string | null
          pages_no_text?: number | null
          pages_total?: number | null
          status?: string | null
          storage_path?: string | null
          summary?: string | null
          summary_generated_at?: string | null
          summary_is_partial?: boolean
          summary_model?: string | null
        }
        Update: {
          chunk_count?: number | null
          created_at?: string | null
          embedding_status?: string | null
          error_message?: string | null
          file_type?: string | null
          filename?: string
          id?: string
          is_sample?: boolean
          kb_id?: string
          markdown_content?: string | null
          pages_no_text?: number | null
          pages_total?: number | null
          status?: string | null
          storage_path?: string | null
          summary?: string | null
          summary_generated_at?: string | null
          summary_is_partial?: boolean
          summary_model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_kb_id_fkey"
            columns: ["kb_id"]
            isOneToOne: false
            referencedRelation: "knowledge_bases"
            referencedColumns: ["id"]
          },
        ]
      }
      free_ai_pool: {
        Row: {
          at: string
          day: string
          held_usd: number
          id: string
          kind: string | null
          known_usd: number | null
          spent_usd: number | null
          user_id: string | null
          young: boolean
        }
        Insert: {
          at?: string
          day: string
          held_usd: number
          id?: string
          kind?: string | null
          known_usd?: number | null
          spent_usd?: number | null
          user_id?: string | null
          young: boolean
        }
        Update: {
          at?: string
          day?: string
          held_usd?: number
          id?: string
          kind?: string | null
          known_usd?: number | null
          spent_usd?: number | null
          user_id?: string | null
          young?: boolean
        }
        Relationships: []
      }
      iap_events: {
        Row: {
          created_at: string
          detail: string | null
          event: string
          id: string
          source: string
          user_id: string
        }
        Insert: {
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      knowledge_bases: {
        Row: {
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          language: string | null
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          language?: string | null
          name: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          language?: string | null
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_bases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string | null
          id: string
          role: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string | null
          id?: string
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string | null
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_views: {
        Row: {
          day: string
          place: string
          platform: string
          seen_at: string
          user_id: string
        }
        Insert: {
          day?: string
          place: string
          platform: string
          seen_at?: string
          user_id: string
        }
        Update: {
          day?: string
          place?: string
          platform?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pricing_views: {
        Row: {
          day: string
          views: number
        }
        Insert: {
          day: string
          views: number
        }
        Update: {
          day?: string
          views?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string | null
          email: string
          full_name: string | null
          id: string
          plan: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          full_name?: string | null
          id: string
          plan?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          full_name?: string | null
          id?: string
          plan?: string | null
        }
        Relationships: []
      }
      quiz_items: {
        Row: {
          correct_index: number
          id: string
          options: Json
          position: number
          question: string
          quiz_id: string
        }
        Insert: {
          correct_index: number
          id?: string
          options: Json
          position: number
          question: string
          quiz_id: string
        }
        Update: {
          correct_index?: number
          id?: string
          options?: Json
          position?: number
          question?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_items_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_mistakes: {
        Row: {
          created_at: string
          due_on: string
          last_wrong_at: string
          quiz_item_id: string
          stage: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          due_on: string
          last_wrong_at?: string
          quiz_item_id: string
          stage?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          due_on?: string
          last_wrong_at?: string
          quiz_item_id?: string
          stage?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_mistakes_quiz_item_id_fkey"
            columns: ["quiz_item_id"]
            isOneToOne: false
            referencedRelation: "quiz_items"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          created_at: string | null
          document_id: string
          generated_at: string | null
          id: string
          is_partial: boolean
          lang: string
          model: string | null
        }
        Insert: {
          created_at?: string | null
          document_id: string
          generated_at?: string | null
          id?: string
          is_partial?: boolean
          lang?: string
          model?: string | null
        }
        Update: {
          created_at?: string | null
          document_id?: string
          generated_at?: string | null
          id?: string
          is_partial?: boolean
          lang?: string
          model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_passes: {
        Row: {
          email_hash: string | null
          expires_at: string
          token_hash: string
        }
        Insert: {
          email_hash?: string | null
          expires_at: string
          token_hash: string
        }
        Update: {
          email_hash?: string | null
          expires_at?: string
          token_hash?: string
        }
        Relationships: []
      }
      signup_platforms: {
        Row: {
          platform: string
          recorded_at: string
          user_id: string
        }
        Insert: {
          platform: string
          recorded_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          recorded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_events: {
        Row: {
          id: string
          kind: string
          occurred_at: string
          user_id: string
        }
        Insert: {
          id?: string
          kind: string
          occurred_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          occurred_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string | null
          current_period_end: string | null
          id: string
          paddle_customer_id: string | null
          paddle_subscription_id: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_period_end?: string | null
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_period_end?: string | null
          id?: string
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      usage_counters: {
        Row: {
          day: string
          query_count: number
          quiz_count: number
          removed_conversations: number
          removed_uploads: number
          summary_count: number
          upload_count: number
          user_id: string
        }
        Insert: {
          day?: string
          query_count?: number
          quiz_count?: number
          removed_conversations?: number
          removed_uploads?: number
          summary_count?: number
          upload_count?: number
          user_id: string
        }
        Update: {
          day?: string
          query_count?: number
          quiz_count?: number
          removed_conversations?: number
          removed_uploads?: number
          summary_count?: number
          upload_count?: number
          user_id?: string
        }
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string | null
          email: string
          id: string
          plan: string | null
        }
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          plan?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          plan?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_spend_since: {
        Args: { p_since: string; p_user: string }
        Returns: number
      }
      current_streak: { Args: { p_time_zone: string }; Returns: number }
      delete_document: {
        Args: { p_doc: string; p_user: string }
        Returns: Json
      }
      delete_subject: { Args: { p_kb: string; p_user: string }; Returns: Json }
      free_ai_reserve: {
        Args: {
          p_all: number
          p_usd: number
          p_user: string
          p_young: number
          p_young_days: number
        }
        Returns: Json
      }
      free_ai_reserve_for_account: {
        Args: {
          p_account: number
          p_all: number
          p_kind: string
          p_usd: number
          p_user: string
          p_young: number
          p_young_days: number
        }
        Returns: Json
      }
      free_ai_settle: {
        Args: { p_id: string; p_usd: number }
        Returns: boolean
      }
      free_ai_settle_for_account: {
        Args: { p_id: string; p_known: number; p_usd: number }
        Returns: boolean
      }
      has_unresolved_deletion_orphan: { Args: never; Returns: boolean }
      increment_usage: { Args: { p_kind: string }; Returns: number }
      kf_pricing_view: { Args: never; Returns: boolean }
      kf_signup_pass_forget: { Args: { p_email: string }; Returns: number }
      kf_signup_pass_give: {
        Args: { p_email: string; p_token: string }
        Returns: boolean
      }
      kf_signup_pass_hook: { Args: { event: Json }; Returns: Json }
      kf_signup_pass_sweep: { Args: never; Returns: number }
      match_chunks: {
        Args: {
          match_count?: number
          match_kb_id: string
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          chunk_index: number
          content: string
          document_id: string
          filename: string
          id: string
          similarity: number
        }[]
      }
      record_study_event: { Args: { p_kind: string }; Returns: string }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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

