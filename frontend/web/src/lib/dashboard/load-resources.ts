import {
  dashboardApi,
  type BusinessDashboard,
  type DashboardRangeKind,
  type SystemDashboard,
} from '@/lib/api/dashboard'
import {
  emptyResource,
  loadingResource,
  readyResource,
  rejectedResource,
  type ResourceState,
} from './resource-state'

export type DashboardResources = {
  business: ResourceState<BusinessDashboard>
  system: ResourceState<SystemDashboard>
}

export async function loadDashboardResources(
  range: DashboardRangeKind,
  previous: DashboardResources = { business: emptyResource(), system: emptyResource() },
  target: 'all' | 'business' | 'system' = 'all',
): Promise<DashboardResources> {
  const loadBusiness = target === 'all' || target === 'business'
  const loadSystem = target === 'all' || target === 'system'
  const [businessResult, systemResult] = await Promise.allSettled([
    loadBusiness ? dashboardApi.business(range) : Promise.resolve(previous.business.data),
    loadSystem ? dashboardApi.system(range) : Promise.resolve(previous.system.data),
  ])

  let business = loadBusiness ? loadingResource(previous.business) : previous.business
  let system = loadSystem ? loadingResource(previous.system) : previous.system

  if (loadBusiness) {
    if (businessResult.status === 'fulfilled' && businessResult.value) {
      business = readyResource(businessResult.value, businessResult.value.generatedAt)
    } else if (businessResult.status === 'rejected') {
      business = rejectedResource(previous.business, businessResult.reason)
    }
  }
  if (loadSystem) {
    if (systemResult.status === 'fulfilled' && systemResult.value) {
      system = readyResource(systemResult.value, systemResult.value.generatedAt)
    } else if (systemResult.status === 'rejected') {
      system = rejectedResource(previous.system, systemResult.reason)
    }
  }

  return { business, system }
}
