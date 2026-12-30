// Central re-exports used by customer dashboard sections.

// Lucide icons are exported as a named group so sections can import them
// in one statement without creating duplicate identifier errors.
export const DashboardIcons = [
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
] as const;

export { SafeImage } from '../imageRegistry';
export { dispatchNotification } from '../lib/notificationDispatcher';

export { AddressSection } from './AddressSection';
export { AccountSettingsSection } from './AccountSettingsSection';
export { default as ReviewsSection } from './dashboards/sections/ReviewsSection';
export { default as SettingsSection } from './dashboards/sections/SettingsSection';
export { default as NotificationsSection } from './dashboards/sections/NotificationsSection';
export { default as OverviewSection } from './dashboards/sections/OverviewSection';
export { default as OrdersSection } from './dashboards/sections/OrdersSection';
export { default as TrackSection } from './dashboards/sections/TrackSection';
export { default as WishlistSection } from './dashboards/sections/WishlistSection';
export { default as AddressesSection } from './dashboards/sections/AddressesSection';
export { default as ProfileSection } from './dashboards/sections/ProfileSection';
export { default as CustomerInvoices } from './CustomerInvoices';
export { default as CustomerSupport } from './CustomerSupport';
export { default as EnterpriseOrderManagement } from './EnterpriseOrderManagement';
export { default as TrackOrder } from './TrackOrder';
