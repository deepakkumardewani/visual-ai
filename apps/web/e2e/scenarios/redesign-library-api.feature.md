# Library API: filters, rename, favorite, bulk delete

# evidence: apps/api/src/routes/media.ts (GET /media/assets, PATCH /media/assets/:id, POST /media/assets/delete), apps/api/src/services/media-asset-service.ts, packages/shared/src/schemas/media.ts, e2e/support/mediaAssetSeed.ts

## @critical GET /media/assets with feature, q, sort and favorite returns only owned matching assets

## @critical PATCH rename and favorite persist and a non-owner is refused

## @critical bulk delete returns per-id results and is capped at 100

## @high bulk delete reports unknown and foreign ids as not_found without touching them

## @high paging across equal sort keys returns each item once
