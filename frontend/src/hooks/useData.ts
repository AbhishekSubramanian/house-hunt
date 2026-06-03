import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { buildListingsQuery, fetchListings, fetchMeta, refreshListings } from '../lib/api'
import type { Filters } from '../lib/types'

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: fetchMeta })
}

export function useListings(filters: Filters) {
  const qs = buildListingsQuery(filters)
  return useQuery({
    queryKey: ['listings', qs],
    queryFn: () => fetchListings(filters),
    placeholderData: (prev) => prev,
  })
}

export function useRefresh() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: refreshListings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['listings'] })
      qc.invalidateQueries({ queryKey: ['meta'] })
    },
  })
}
