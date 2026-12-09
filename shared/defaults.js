// Default website content. These values mirror the original static website, so the
// site looks exactly the same until an admin changes something in the dashboard.

export const DEFAULT_CONTACT = {
  companyName: "SAK Builders & Developers",
  phone: "+91 79950 40732",
  whatsapp: "917995040732",
  email: "sakbuildersdevelopers@gmail.com",
  address: "Rethibowli, Gudimalkapur,\nHyderabad, Telangana 500006",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Rethibowli+Gudimalkapur+Hyderabad+500006",
  hours: "",
};

export const SERVICE_ICONS = ["house", "apartment", "commercial", "renovation", "planning"];

export const DEFAULT_CONTENT = {
  heroTitle: "We build\nit",
  heroAccent: "right.",
  heroText:
    "SAK Builders & Developers constructs homes, apartments and commercial buildings in Hyderabad, with careful planning, honest costs and strong workmanship.",
  heroPrimaryCta: "Get a free quote",
  heroSecondaryCta: "See what we build",
  stripItems: ["Building Excellence", "Residential", "Commercial", "Villas", "Apartments", "Renovation", "Hyderabad"],
  servicesTitle: "What we build",
  servicesIntro: "From a single house to a full development, one team handles it from foundation to handover.",
  services: [
    { icon: "house", title: "Houses & villas", text: "Independent houses and villas built to your plan, budget and timeline." },
    { icon: "apartment", title: "Apartments", text: "Multi-storey residential buildings with solid structure and clean finishing." },
    { icon: "commercial", title: "Commercial buildings", text: "Offices, showrooms and shops designed for daily business use." },
    { icon: "renovation", title: "Renovation & interiors", text: "Remodelling, repairs and interior work that make an old space feel new." },
    { icon: "planning", title: "Planning & approvals", text: "Drawings, estimates and project management so nothing is left to chance." },
  ],
  projectsTitle: "Our work",
  projectsIntro: "A look at the kinds of buildings we construct.",
  galleryTitle: "Gallery",
  galleryIntro: "Photos from our sites, from foundation work to finished interiors.",
  processTitle: "How we work",
  processIntro: "Four clear stages, so you always know what happens next.",
  steps: [
    { title: "Plan", text: "We visit the site, listen to your needs and prepare a clear estimate." },
    { title: "Design", text: "Drawings and layouts are finalised with you before work begins." },
    { title: "Build", text: "Our team constructs with quality materials and regular progress updates." },
    { title: "Handover", text: "Final checks, finishing touches and the keys in your hand." },
  ],
  badgeQuote: "Building Excellence",
  badgeText: "This is the standard we hold every site to, from the first foundation line to the last coat of paint.",
  whyTitle: "Why choose SAK",
  whyPoints: [
    { title: "Honest pricing", text: "A written estimate before work starts, with no hidden extras." },
    { title: "Quality materials", text: "Good steel, cement and finishes that last for decades." },
    { title: "On-time delivery", text: "A clear schedule and regular updates through the build." },
    { title: "Local team", text: "Based in Hyderabad, easy to reach and quick to visit your site." },
  ],
  contactTitle: "Let’s talk about your project",
  contactIntro: "Call, message or send the form. We reply quickly.",
  projectTypes: ["House / Villa", "Apartments", "Commercial building", "Renovation"],
};

export const PROJECT_STATUSES = ["completed", "ongoing", "upcoming"];
export const ENQUIRY_STATUSES = ["new", "contacted", "in-progress", "closed"];
