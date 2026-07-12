import type {
  ListActivitiesQuery,
  ListCompaniesQuery,
  ListOpportunitiesQuery
} from "@prospectflow/shared";

export const queryKeys = {
  dashboard: {
    all: ["dashboard"] as const,
    summary: ["dashboard", "summary"] as const,
    funnel: ["dashboard", "funnel"] as const,
    services: ["dashboard", "services"] as const,
    cities: ["dashboard", "cities"] as const,
    recentActivities: ["dashboard", "recent-activities"] as const
  },
  opportunities: {
    all: ["opportunities"] as const,
    list: (params: Partial<ListOpportunitiesQuery>) =>
      ["opportunities", "list", params] as const,
    detail: (id: string) => ["opportunities", "detail", id] as const,
    transitions: (id: string) =>
      ["opportunities", "transitions", id] as const
  },
  companies: {
    all: ["companies"] as const,
    list: (params: Partial<ListCompaniesQuery>) =>
      ["companies", "list", params] as const,
    detail: (id: string) => ["companies", "detail", id] as const
  },
  crm: {
    all: ["crm"] as const,
    board: ["crm", "board"] as const,
    activities: (params: Partial<ListActivitiesQuery> = {}) =>
      ["crm", "activities", params] as const
  },
  credits: {
    all: ["credits"] as const
  },
  radar: {
    all: ["radar"] as const,
    discover: (city: string, segment: string) =>
      ["radar-discover", city, segment] as const,
    companies: (city: string, categories: string[]) =>
      ["radar", "companies", city, [...categories].sort()] as const,
    evidence: (companyId: string) => ["radar", "evidence", companyId] as const
  },
  hermes: {
    all: ["hermes"] as const,
    approvals: ["hermes", "approvals"] as const
  }
} as const;
