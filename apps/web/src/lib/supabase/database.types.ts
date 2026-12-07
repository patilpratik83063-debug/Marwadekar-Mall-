
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "account_deletion_requests": {
                  Row: {
                    "created_at": string,"id": string,"reason": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"reason"?: string | null,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"reason"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_deletion_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"addresses": {
                  Row: {
                    "area": string | null,"created_at": string,"id": string,"is_default": boolean,"label": string,"landmark": string | null,"lat": number | null,"line1": string,"line2": string | null,"lng": number | null,"name": string,"phone": string,"pincode": string,"updated_at": string,"user_id": string,"zone_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"label"?: string,"landmark"?: string | null,"lat"?: number | null,"line1": string,"line2"?: string | null,"lng"?: number | null,"name": string,"phone": string,"pincode": string,"updated_at"?: string,"user_id": string,"zone_id"?: string | null
                  }
                  Update: {
                    "area"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"label"?: string,"landmark"?: string | null,"lat"?: number | null,"line1"?: string,"line2"?: string | null,"lng"?: number | null,"name"?: string,"phone"?: string,"pincode"?: string,"updated_at"?: string,"user_id"?: string,"zone_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "addresses_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "delivery_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"app_settings": {
                  Row: {
                    "address": string,"announcement": NonNullable<Json>,"asap_enabled": boolean,"cod_enabled": boolean,"cod_max_order_paise": number | null,"contact_phone": string,"created_at": string,"delivery_fee_paise": number,"delivery_promise": string,"email": string,"force_update_message": string,"free_delivery_threshold_paise": number | null,"holidays": (string)[],"hours": NonNullable<Json>,"id": boolean,"logo_url": string | null,"maintenance_message": string,"maintenance_mode": boolean,"map_url": string,"min_app_version": string,"min_order_paise": number,"online_payment_enabled": boolean,"packaging_fee_paise": number,"policies": NonNullable<Json>,"popular_searches": (string)[],"prices_include_gst": boolean,"slot_mode": boolean,"small_cart_fee_paise": number,"small_cart_threshold_paise": number,"store_closed_manual": boolean,"store_closed_message": string,"store_lat": number | null,"store_lng": number | null,"store_name": string,"tagline": string,"theme": NonNullable<Json>,"timezone": string,"updated_at": string,"version": number,"whatsapp_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"announcement"?: NonNullable<Json>,"asap_enabled"?: boolean,"cod_enabled"?: boolean,"cod_max_order_paise"?: number | null,"contact_phone"?: string,"created_at"?: string,"delivery_fee_paise"?: number,"delivery_promise"?: string,"email"?: string,"force_update_message"?: string,"free_delivery_threshold_paise"?: number | null,"holidays"?: (string)[],"hours"?: NonNullable<Json>,"id"?: boolean,"logo_url"?: string | null,"maintenance_message"?: string,"maintenance_mode"?: boolean,"map_url"?: string,"min_app_version"?: string,"min_order_paise"?: number,"online_payment_enabled"?: boolean,"packaging_fee_paise"?: number,"policies"?: NonNullable<Json>,"popular_searches"?: (string)[],"prices_include_gst"?: boolean,"slot_mode"?: boolean,"small_cart_fee_paise"?: number,"small_cart_threshold_paise"?: number,"store_closed_manual"?: boolean,"store_closed_message"?: string,"store_lat"?: number | null,"store_lng"?: number | null,"store_name"?: string,"tagline"?: string,"theme"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"version"?: number,"whatsapp_number"?: string
                  }
                  Update: {
                    "address"?: string,"announcement"?: NonNullable<Json>,"asap_enabled"?: boolean,"cod_enabled"?: boolean,"cod_max_order_paise"?: number | null,"contact_phone"?: string,"created_at"?: string,"delivery_fee_paise"?: number,"delivery_promise"?: string,"email"?: string,"force_update_message"?: string,"free_delivery_threshold_paise"?: number | null,"holidays"?: (string)[],"hours"?: NonNullable<Json>,"id"?: boolean,"logo_url"?: string | null,"maintenance_message"?: string,"maintenance_mode"?: boolean,"map_url"?: string,"min_app_version"?: string,"min_order_paise"?: number,"online_payment_enabled"?: boolean,"packaging_fee_paise"?: number,"policies"?: NonNullable<Json>,"popular_searches"?: (string)[],"prices_include_gst"?: boolean,"slot_mode"?: boolean,"small_cart_fee_paise"?: number,"small_cart_threshold_paise"?: number,"store_closed_manual"?: boolean,"store_closed_message"?: string,"store_lat"?: number | null,"store_lng"?: number | null,"store_name"?: string,"tagline"?: string,"theme"?: NonNullable<Json>,"timezone"?: string,"updated_at"?: string,"version"?: number,"whatsapp_number"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"banners": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"id": string,"image_url": string,"is_active": boolean,"link_type": Database["public"]['Enums']["link_type"],"link_value": string | null,"platform": Database["public"]['Enums']["platform_target"],"sort_order": number,"starts_at": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"image_url": string,"is_active"?: boolean,"link_type"?: Database["public"]['Enums']["link_type"],"link_value"?: string | null,"platform"?: Database["public"]['Enums']["platform_target"],"sort_order"?: number,"starts_at"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"id"?: string,"image_url"?: string,"is_active"?: boolean,"link_type"?: Database["public"]['Enums']["link_type"],"link_value"?: string | null,"platform"?: Database["public"]['Enums']["platform_target"],"sort_order"?: number,"starts_at"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "cart_id": string,"created_at": string,"id": string,"qty": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cart_id": string,"created_at"?: string,"id"?: string,"qty": number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "cart_id"?: string,"created_at"?: string,"id"?: string,"qty"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"carts": {
                  Row: {
                    "created_at": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "color": string | null,"created_at": string,"icon": string | null,"id": string,"image_url": string | null,"is_active": boolean,"name_en": string,"name_mr": string | null,"parent_id": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"icon"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name_en": string,"name_mr"?: string | null,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"icon"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name_en"?: string,"name_mr"?: string | null,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_products": {
                  Row: {
                    "collection_id": string,"product_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"product_id": string,"sort_order"?: number
                  }
                  Update: {
                    "collection_id"?: string,"product_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_products_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"image_url": string | null,"is_active": boolean,"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"discount_paise": number,"id": string,"order_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"discount_paise": number,"id"?: string,"order_id": string,"user_id": string
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"discount_paise"?: number,"id"?: string,"order_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"description": string,"first_order_only": boolean,"id": string,"is_active": boolean,"is_visible": boolean,"max_discount_paise": number | null,"min_order_paise": number,"per_user_limit": number | null,"total_usage_limit": number | null,"type": Database["public"]['Enums']["coupon_type"],"updated_at": string,"used_count": number,"valid_from": string | null,"valid_to": string | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string,"first_order_only"?: boolean,"id"?: string,"is_active"?: boolean,"is_visible"?: boolean,"max_discount_paise"?: number | null,"min_order_paise"?: number,"per_user_limit"?: number | null,"total_usage_limit"?: number | null,"type": Database["public"]['Enums']["coupon_type"],"updated_at"?: string,"used_count"?: number,"valid_from"?: string | null,"valid_to"?: string | null,"value": number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string,"first_order_only"?: boolean,"id"?: string,"is_active"?: boolean,"is_visible"?: boolean,"max_discount_paise"?: number | null,"min_order_paise"?: number,"per_user_limit"?: number | null,"total_usage_limit"?: number | null,"type"?: Database["public"]['Enums']["coupon_type"],"updated_at"?: string,"used_count"?: number,"valid_from"?: string | null,"valid_to"?: string | null,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"customer_notes": {
                  Row: {
                    "notes": string,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notes"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "notes"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_slots": {
                  Row: {
                    "booked_count": number,"capacity": number,"created_at": string,"cutoff_minutes": number,"end_time": string,"id": string,"is_active": boolean,"label": string,"slot_date": string,"start_time": string,"template_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booked_count"?: number,"capacity": number,"created_at"?: string,"cutoff_minutes"?: number,"end_time": string,"id"?: string,"is_active"?: boolean,"label": string,"slot_date": string,"start_time": string,"template_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "booked_count"?: number,"capacity"?: number,"created_at"?: string,"cutoff_minutes"?: number,"end_time"?: string,"id"?: string,"is_active"?: boolean,"label"?: string,"slot_date"?: string,"start_time"?: string,"template_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_slots_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "slot_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_zones": {
                  Row: {
                    "created_at": string,"fee_paise": number | null,"id": string,"is_active": boolean,"min_order_paise": number | null,"name": string,"pincodes": (string)[],"radius_km": number | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fee_paise"?: number | null,"id"?: string,"is_active"?: boolean,"min_order_paise"?: number | null,"name": string,"pincodes"?: (string)[],"radius_km"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"fee_paise"?: number | null,"id"?: string,"is_active"?: boolean,"min_order_paise"?: number | null,"name"?: string,"pincodes"?: (string)[],"radius_km"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"home_sections": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"ends_at": string | null,"id": string,"is_active": boolean,"platform": Database["public"]['Enums']["platform_target"],"sort_order": number,"starts_at": string | null,"subtitle": string,"title": string,"type": Database["public"]['Enums']["home_section_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"platform"?: Database["public"]['Enums']["platform_target"],"sort_order"?: number,"starts_at"?: string | null,"subtitle"?: string,"title"?: string,"type": Database["public"]['Enums']["home_section_type"],"updated_at"?: string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"platform"?: Database["public"]['Enums']["platform_target"],"sort_order"?: number,"starts_at"?: string | null,"subtitle"?: string,"title"?: string,"type"?: Database["public"]['Enums']["home_section_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_reads": {
                  Row: {
                    "notification_id": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "notification_id": string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "notification_id"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_reads_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"image_url": string | null,"link_type": Database["public"]['Enums']["link_type"],"link_value": string | null,"title": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_url"?: string | null,"link_type"?: Database["public"]['Enums']["link_type"],"link_value"?: string | null,"title": string,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_url"?: string | null,"link_type"?: Database["public"]['Enums']["link_type"],"link_value"?: string | null,"title"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"id": string,"image_url": string | null,"line_total_paise": number,"mrp_paise": number,"order_id": string,"price_paise": number,"product_id": string | null,"product_name": string,"qty": number,"variant_id": string | null,"variant_label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"image_url"?: string | null,"line_total_paise": number,"mrp_paise": number,"order_id": string,"price_paise": number,"product_id"?: string | null,"product_name": string,"qty": number,"variant_id"?: string | null,"variant_label": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"image_url"?: string | null,"line_total_paise"?: number,"mrp_paise"?: number,"order_id"?: string,"price_paise"?: number,"product_id"?: string | null,"product_name"?: string,"qty"?: number,"variant_id"?: string | null,"variant_label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"id": string,"note": string | null,"order_id": string,"status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"order_id": string,"status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"id"?: string,"note"?: string | null,"order_id"?: string,"status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": NonNullable<Json>,"assigned_to": string | null,"cancel_reason": string | null,"coupon_code": string | null,"coupon_id": string | null,"created_at": string,"customer_name": string,"customer_phone": string,"delivered_at": string | null,"delivery_fee_paise": number,"delivery_type": Database["public"]['Enums']["delivery_type"],"discount_paise": number,"id": string,"mrp_total_paise": number,"notes": string | null,"order_no": string,"packaging_fee_paise": number,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"placed_at": string | null,"platform": string,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"slot_id": string | null,"slot_label": string | null,"small_cart_fee_paise": number,"status": Database["public"]['Enums']["order_status"],"stock_reserved": boolean,"subtotal_paise": number,"total_paise": number,"updated_at": string,"user_id": string,"zone_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": NonNullable<Json>,"assigned_to"?: string | null,"cancel_reason"?: string | null,"coupon_code"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"customer_name"?: string,"customer_phone"?: string,"delivered_at"?: string | null,"delivery_fee_paise"?: number,"delivery_type"?: Database["public"]['Enums']["delivery_type"],"discount_paise"?: number,"id"?: string,"mrp_total_paise": number,"notes"?: string | null,"order_no"?: string,"packaging_fee_paise"?: number,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"placed_at"?: string | null,"platform"?: string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"slot_id"?: string | null,"slot_label"?: string | null,"small_cart_fee_paise"?: number,"status": Database["public"]['Enums']["order_status"],"stock_reserved"?: boolean,"subtotal_paise": number,"total_paise": number,"updated_at"?: string,"user_id": string,"zone_id"?: string | null
                  }
                  Update: {
                    "address"?: NonNullable<Json>,"assigned_to"?: string | null,"cancel_reason"?: string | null,"coupon_code"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"customer_name"?: string,"customer_phone"?: string,"delivered_at"?: string | null,"delivery_fee_paise"?: number,"delivery_type"?: Database["public"]['Enums']["delivery_type"],"discount_paise"?: number,"id"?: string,"mrp_total_paise"?: number,"notes"?: string | null,"order_no"?: string,"packaging_fee_paise"?: number,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"placed_at"?: string | null,"platform"?: string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"slot_id"?: string | null,"slot_label"?: string | null,"small_cart_fee_paise"?: number,"status"?: Database["public"]['Enums']["order_status"],"stock_reserved"?: boolean,"subtotal_paise"?: number,"total_paise"?: number,"updated_at"?: string,"user_id"?: string,"zone_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_slot_id_fkey"
      columns: ["slot_id"]
isOneToOne: false
      referencedRelation: "delivery_slots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "delivery_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"created_at": string,"id": string,"order_id": string,"provider": string,"provider_order_id": string | null,"provider_payment_id": string | null,"raw": NonNullable<Json>,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"id"?: string,"order_id": string,"provider"?: string,"provider_order_id"?: string | null,"provider_payment_id"?: string | null,"raw"?: NonNullable<Json>,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"id"?: string,"order_id"?: string,"provider"?: string,"provider_order_id"?: string | null,"provider_payment_id"?: string | null,"raw"?: NonNullable<Json>,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "created_at": string,"id": string,"product_id": string,"sort_order": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"product_id": string,"sort_order"?: number,"url": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"product_id"?: string,"sort_order"?: number,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_requests": {
                  Row: {
                    "created_at": string,"id": string,"note": string | null,"query": string,"status": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"query": string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"query"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "barcode": string | null,"created_at": string,"id": string,"is_active": boolean,"label": string,"low_stock_threshold": number,"manual_out_of_stock": boolean,"mrp_paise": number,"price_paise": number,"product_id": string,"sku": string | null,"sort_order": number,"stock_qty": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label": string,"low_stock_threshold"?: number,"manual_out_of_stock"?: boolean,"mrp_paise": number,"price_paise": number,"product_id": string,"sku"?: string | null,"sort_order"?: number,"stock_qty"?: number,"updated_at"?: string
                  }
                  Update: {
                    "barcode"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"label"?: string,"low_stock_threshold"?: number,"manual_out_of_stock"?: boolean,"mrp_paise"?: number,"price_paise"?: number,"product_id"?: string,"sku"?: string | null,"sort_order"?: number,"stock_qty"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "brand": string | null,"category_id": string,"created_at": string,"description": string,"id": string,"in_stock": boolean,"is_active": boolean,"is_featured": boolean,"is_veg": boolean | null,"max_discount_pct": number,"max_qty_per_order": number,"min_mrp_paise": number | null,"min_price_paise": number | null,"name_en": string,"name_mr": string | null,"search_keywords": string,"search_text": string,"slug": string,"subcategory_id": string | null,"tags": (string)[],"thumbnail_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"category_id": string,"created_at"?: string,"description"?: string,"id"?: string,"in_stock"?: boolean,"is_active"?: boolean,"is_featured"?: boolean,"is_veg"?: boolean | null,"max_discount_pct"?: number,"max_qty_per_order"?: number,"min_mrp_paise"?: number | null,"min_price_paise"?: number | null,"name_en": string,"name_mr"?: string | null,"search_keywords"?: string,"search_text"?: string,"slug": string,"subcategory_id"?: string | null,"tags"?: (string)[],"thumbnail_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "brand"?: string | null,"category_id"?: string,"created_at"?: string,"description"?: string,"id"?: string,"in_stock"?: boolean,"is_active"?: boolean,"is_featured"?: boolean,"is_veg"?: boolean | null,"max_discount_pct"?: number,"max_qty_per_order"?: number,"min_mrp_paise"?: number | null,"min_price_paise"?: number | null,"name_en"?: string,"name_mr"?: string | null,"search_keywords"?: string,"search_text"?: string,"slug"?: string,"subcategory_id"?: string | null,"tags"?: (string)[],"thumbnail_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_subcategory_id_fkey"
      columns: ["subcategory_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_blocked": boolean,"login_id": string | null,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_blocked"?: boolean,"login_id"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_blocked"?: boolean,"login_id"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"search_synonyms": {
                  Row: {
                    "created_at": string,"id": string,"synonyms": (string)[],"term": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"synonyms"?: (string)[],"term": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"synonyms"?: (string)[],"term"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"slot_templates": {
                  Row: {
                    "capacity": number,"created_at": string,"cutoff_minutes": number,"end_time": string,"id": string,"is_active": boolean,"label": string,"sort_order": number,"start_time": string,"updated_at": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number,"created_at"?: string,"cutoff_minutes"?: number,"end_time": string,"id"?: string,"is_active"?: boolean,"label": string,"sort_order"?: number,"start_time": string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "capacity"?: number,"created_at"?: string,"cutoff_minutes"?: number,"end_time"?: string,"id"?: string,"is_active"?: boolean,"label"?: string,"sort_order"?: number,"start_time"?: string,"updated_at"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    
                  ]
                },"staff_permissions": {
                  Row: {
                    "can_catalogue": boolean,"can_offers": boolean,"can_orders": boolean,"can_reports": boolean,"can_settings": boolean,"can_stock": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "can_catalogue"?: boolean,"can_offers"?: boolean,"can_orders"?: boolean,"can_reports"?: boolean,"can_settings"?: boolean,"can_stock"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "can_catalogue"?: boolean,"can_offers"?: boolean,"can_orders"?: boolean,"can_reports"?: boolean,"can_settings"?: boolean,"can_stock"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_permissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wishlists": {
                  Row: {
                    "created_at": string,"product_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"product_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"product_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlists_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wishlists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_build_quote":
{ Args: { "p_coupon_code": string,"p_items": Json,"p_user_id": string,"p_zone_id": string,"p_zone_known": boolean }; Returns: Json
                           },
"_clear_cart_for_order":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"_fail":
{ Args: { "p_code": string,"p_message": string }; Returns: undefined
                           },
"_validate_coupon":
{ Args: { "p_code": string,"p_subtotal": number,"p_user_id": string }; Returns: Json
                           },
"adjust_stock":
{ Args: { "p_delta": number,"p_reason"?: string,"p_variant_id": string }; Returns: number
                           },
"admin_dashboard":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"available_slots":
{ Args: { "p_days"?: number }; Returns: {
              "booked_count": number,"capacity": number,"end_time": string,"id": string,"is_full": boolean,"label": string,"slot_date": string,"start_time": string
            }[]
                           },
"cancel_my_order":
{ Args: { "p_order_id": string,"p_reason"?: string }; Returns: undefined
                           },
"cancel_stale_pending_orders":
{ Args: { "p_minutes"?: number }; Returns: number
                           },
"check_serviceability":
{ Args: { "p_lat"?: number,"p_lng"?: number,"p_pincode"?: string }; Returns: Json
                           },
"current_role_name":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"distance_km":
{ Args: { "lat1": number,"lat2": number,"lng1": number,"lng2": number }; Returns: number
                           },
"generate_delivery_slots":
{ Args: { "p_days"?: number }; Returns: number
                           },
"has_permission":
{ Args: { "perm": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_live":
{ Args: { "p_active": boolean,"p_ends": string,"p_starts": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_order_paid":
{ Args: { "p_amount_paise": number,"p_raw"?: Json,"p_razorpay_order_id": string,"p_razorpay_payment_id": string }; Returns: Json
                           },
"mark_payment_failed":
{ Args: { "p_raw"?: Json,"p_razorpay_order_id": string,"p_razorpay_payment_id": string }; Returns: undefined
                           },
"merge_cart":
{ Args: { "p_items": Json }; Returns: undefined
                           },
"place_order":
{ Args: { "p_address_id": string,"p_coupon_code"?: string,"p_delivery_type": Database["public"]['Enums']["delivery_type"],"p_items": Json,"p_notes"?: string,"p_payment_method": Database["public"]['Enums']["payment_method"],"p_platform"?: string,"p_slot_id": string,"p_user_id": string }; Returns: Json
                           },
"quote_cart":
{ Args: { "p_address_id"?: string,"p_coupon_code"?: string,"p_items": Json,"p_pincode"?: string }; Returns: Json
                           },
"refresh_product_cache":
{ Args: { "p_product_id": string }; Returns: undefined
                           },
"resolve_search_terms":
{ Args: { "p_query": string }; Returns: (string)[]
                           },
"resolve_zone":
{ Args: { "p_lat"?: number,"p_lng"?: number,"p_pincode"?: string }; Returns: string
                           },
"search_products":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: {
              "brand": string | null,
"category_id": string,
"created_at": string,
"description": string,
"id": string,
"in_stock": boolean,
"is_active": boolean,
"is_featured": boolean,
"is_veg": boolean | null,
"max_discount_pct": number,
"max_qty_per_order": number,
"min_mrp_paise": number | null,
"min_price_paise": number | null,
"name_en": string,
"name_mr": string | null,
"search_keywords": string,
"search_text": string,
"slug": string,
"subcategory_id": string | null,
"tags": (string)[],
"thumbnail_url": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "products"
        isOneToOne: false
        isSetofReturn: true
      } },
"store_status":
{ Args: { "p_at"?: string }; Returns: Json
                           },
"switch_order_to_cod":
{ Args: { "p_order_id": string }; Returns: Json
                           }
          }
          Enums: {
            "coupon_type": "percent"|"flat","delivery_type": "asap"|"slot","home_section_type": "banner_carousel"|"category_grid"|"product_rail"|"offer_strip"|"brand_rail"|"text_notice","link_type": "none"|"category"|"product"|"collection"|"url"|"search","order_status": "pending_payment"|"placed"|"accepted"|"packed"|"out_for_delivery"|"delivered"|"cancelled","payment_method": "online"|"cod","payment_status": "pending"|"paid"|"failed"|"refunded"|"cod_pending"|"cod_collected","platform_target": "app"|"web"|"both","user_role": "customer"|"admin"|"staff"|"delivery"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "coupon_type": ["percent", "flat"],"delivery_type": ["asap", "slot"],"home_section_type": ["banner_carousel", "category_grid", "product_rail", "offer_strip", "brand_rail", "text_notice"],"link_type": ["none", "category", "product", "collection", "url", "search"],"order_status": ["pending_payment", "placed", "accepted", "packed", "out_for_delivery", "delivered", "cancelled"],"payment_method": ["online", "cod"],"payment_status": ["pending", "paid", "failed", "refunded", "cod_pending", "cod_collected"],"platform_target": ["app", "web", "both"],"user_role": ["customer", "admin", "staff", "delivery"]
          }
        }
} as const
