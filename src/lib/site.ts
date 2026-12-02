export const siteName = "Maxmilla";

// Links point at routes that do not exist yet; they are the intended structure.
export const primaryNav = [
  { label: "Women", href: "/women" },
  { label: "Men", href: "/men" },
  { label: "Bags", href: "/bags" },
  { label: "Shoes", href: "/shoes" },
  { label: "Accessories", href: "/accessories" },
] as const;

// Overview of every category. The desktop header only has room for it from
// the xl breakpoint (below that it pushes the wordmark off-centre), so the
// header renders it separately; the mobile menu always lists it.
export const collectionsNav = { label: "Collections", href: "/collections" } as const;

// The desktop header shows "Account" or "Sign in" depending on the session (see
// AccountLink). The mobile menu is static, so it always lists "Account"; a
// visitor who is not signed in is redirected from /account to sign in.
export const accountNav = { label: "Account", href: "/account" } as const;

// The signed-in area's own navigation (src/components/account-nav.tsx). Add a
// section here when its page exists.
export const accountSections = [
  { label: "Overview", href: "/account" },
  { label: "Orders", href: "/account/orders" },
  { label: "Personal details", href: "/account/details" },
] as const;

// The admin area's own navigation (src/app/admin/layout.tsx). Kept apart from
// accountSections so customer and admin nav never mix.
export const adminSections = [
  { label: "Overview", href: "/admin" },
  { label: "Products", href: "/admin/products" },
  { label: "Categories", href: "/admin/categories" },
  { label: "Stock", href: "/admin/stock" },
  { label: "Orders", href: "/admin/orders" },
] as const;

export const footerLinks = [
  {
    title: "Client Service",
    links: [
      { label: "Contact Us", href: "/contact" },
      { label: "Shipping", href: "/shipping" },
      { label: "Returns", href: "/returns" },
      { label: "Size Guide", href: "/size-guide" },
    ],
  },
  {
    title: "The House",
    links: [
      { label: "About", href: "/about" },
      { label: "Journal", href: "/journal" },
      { label: "Careers", href: "/careers" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Cookies", href: "/cookies" },
    ],
  },
] as const;
