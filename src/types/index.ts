export type AdminRole = 'SUPER_ADMIN' | 'ADMIN';

export type AdminStatus = 'active' | 'inactive' | 'suspended' | 'pending' | 'deactivated';

export interface Admin {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  avatar_url?: string;
  status: AdminStatus;
  invited_by?: string;
  invited_at?: string;
  invitation_accepted_at?: string;
  deactivated_at?: string;
  created_at: string;
  updated_at?: string;
  // Computed contribution counts
  total_submissions?: number;
  approved_count?: number;
  pending_count?: number;
  draft_count?: number;
}

export type BusinessStatus = 'draft' | 'submitted' | 'published' | 'archived';

export type PriceLevel = 'budget' | 'mid_range' | 'premium' | 'luxury';

export type FoodType = 'veg' | 'non-veg' | 'egg' | 'vegan';

export interface DayOperatingHours {
  isOpen: boolean;
  open: string;
  close: string;
}

export interface WeeklyOperatingHours {
  monday: DayOperatingHours;
  tuesday: DayOperatingHours;
  wednesday: DayOperatingHours;
  thursday: DayOperatingHours;
  friday: DayOperatingHours;
  saturday: DayOperatingHours;
  sunday: DayOperatingHours;
}

export interface Business {
  id: string;
  name: string;
  category: string;
  description: string;
  phone: string;
  price_level?: PriceLevel | null;
  address?: string | null;
  locality: string;
  google_maps_url: string;
  latitude: number;
  longitude: number;
  opening_hours: WeeklyOperatingHours;
  shop_timings?: string;
  cover_photo_url: string;
  cover_photo_drive_id?: string;
  cover_image_storage_path?: string | null;
  cover_image_public_320_path?: string | null;
  cover_image_public_640_path?: string | null;
  cover_image_public_1200_path?: string | null;
  menu_pdf_drive_link?: string | null;
  menu_pdf_drive_id?: string | null;
  menu_pdf_storage_path?: string | null;
  menu_pdf_public_path?: string | null;
  cover_image_drive_file_id?: string | null;
  menu_pdf_drive_file_id?: string | null;
  drive_folder_id?: string | null;
  media_archival_status?: 'pending' | 'processing' | 'completed' | 'failed' | 'not_applicable';
  media_archived_at?: string | null;
  media_archival_error?: string | null;
  status: BusinessStatus;
  created_by: string;
  created_by_name?: string;
  creator?: {
    id: string;
    full_name: string;
    role?: AdminRole;
  } | null;
  submitted_at?: string;
  approved_by?: string;
  approved_by_name?: string;
  approved_at?: string;
  review_notes?: string;
  reverification_required?: boolean;
  reverification_reason?: string | null;
  reverification_requested_by?: string | null;
  reverification_requested_at?: string | null;
  reverification_completed_at?: string | null;
  last_edited_by?: string | null;
  last_edited_at?: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusinessFeedback {
  id: string;
  business_id: string;
  author_id: string;
  author_name?: string;
  author_role?: AdminRole;
  feedback_type: 'FEEDBACK' | 'REVERIFICATION_REQUEST' | 'CHANGES_REQUESTED' | 'REVERIFICATION_CONFIRMATION';
  message: string;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  business_id: string;
  name: string;
  display_order: number;
  created_at: string;
  items?: MenuItem[];
}

export interface MenuItem {
  id: string;
  business_id: string;
  category_id: string;
  name: string;
  description?: string;
  price: number;
  food_type: FoodType;
  is_available: boolean;
  display_order: number;
  created_at: string;
  updated_at?: string;
}

export interface ActivityLog {
  id: string;
  business_id?: string;
  business_name?: string;
  performed_by?: string;
  performed_by_name?: string;
  performed_by_role?: AdminRole;
  performer?: {
    id: string;
    full_name: string;
    role?: AdminRole;
  } | null;
  action_type: 
    | 'BUSINESS_CREATED'
    | 'BUSINESS_SUBMITTED'
    | 'CHANGES_REQUESTED'
    | 'BUSINESS_APPROVED'
    | 'BUSINESS_PUBLISHED'
    | 'BUSINESS_ARCHIVED'
    | 'BUSINESS_RESTORED'
    | 'BUSINESS_EDITED'
    | 'BUSINESS_DELETED'
    | 'REVERIFICATION_REQUESTED'
    | 'REVERIFICATION_CONFIRMED'
    | 'FEEDBACK_SENT'
    | 'MENU_UPDATED'
    | 'ADMIN_INVITED'
    | 'ADMIN_STATUS_CHANGED';
  description: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface DashboardMetrics {
  total_businesses: number;
  total_businesses_trend: string;
  published_businesses: number;
  published_businesses_trend: string;
  pending_reviews: number;
  active_admins: number;
  active_admins_trend: string;
  active_normal_admins?: number;
  active_super_admins?: number;
  status_breakdown: {
    published: number;
    submitted: number;
    draft: number;
    archived: number;
    total: number;
  };
}

export interface TopContributor {
  rank: number;
  admin_id: string;
  admin_name: string;
  email: string;
  avatar_url?: string;
  approved_count: number;
}

export interface Notification {
  id: string;
  recipient_admin_id: string;
  business_id?: string;
  business_name?: string;
  title: string;
  message: string;
  notification_type: 
    | 'BUSINESS_PUBLISHED' 
    | 'CHANGES_REQUESTED' 
    | 'BUSINESS_REOPENED' 
    | 'REVERIFICATION_REQUIRED'
    | 'REVERIFICATION_CONFIRMED'
    | 'BUSINESS_FEEDBACK'
    | 'SYSTEM';
  read_at?: string;
  created_at: string;
}

export interface NormalAdminMetrics {
  published: number;
  under_review: number;
  drafts: number;
  monthly_position: number | null;
  total_published_all_time: number;
}
