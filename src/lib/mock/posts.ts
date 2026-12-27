import type { BrandPost } from "@/lib/types";

/**
 * MOCK DATA — brand photo posts (D-005). Only brands post (D-048).
 * Each post links to one product. Replaced by GET /v1/posts once the backend exists.
 */
export const posts: BrandPost[] = [
  { id: "pst_1", brandId: "brd_vivendii", productId: "prd_12", caption: "Chrome capsule, back in pink and baby blue.", imageUrl: null, likes: 1240, comments: 86, createdAt: "2026-11-24T18:00:00Z" },
  { id: "pst_2", brandId: "brd_kenneth", productId: "prd_19", caption: "Hand-woven aso-oke on the collar and pockets. Small batch.", imageUrl: null, likes: 980, comments: 41, createdAt: "2026-11-24T12:00:00Z" },
  { id: "pst_3", brandId: "brd_severe", productId: "prd_1", caption: "280gsm. Boxy. Restocked in black.", imageUrl: null, likes: 2110, comments: 132, createdAt: "2026-11-23T16:30:00Z" },
  { id: "pst_4", brandId: "brd_wnc", productId: "prd_16", caption: "Reflective piping for night rides.", imageUrl: null, likes: 640, comments: 22, createdAt: "2026-11-23T09:00:00Z" },
  { id: "pst_5", brandId: "brd_motherlan", productId: "prd_8", caption: "Printed from an old concert poster. No two wash the same.", imageUrl: null, likes: 1530, comments: 97, createdAt: "2026-11-22T19:15:00Z" },
  { id: "pst_6", brandId: "brd_orange", productId: "prd_25", caption: "Supima cotton with a tonal monogram.", imageUrl: null, likes: 870, comments: 35, createdAt: "2026-11-22T11:00:00Z" },
  { id: "pst_7", brandId: "brd_lsp", productId: "prd_5", caption: "Washed linen for December in Lagos.", imageUrl: null, likes: 720, comments: 28, createdAt: "2026-11-21T15:40:00Z" },
  { id: "pst_8", brandId: "brd_cutesaint", productId: "prd_22", caption: "Uneven acid wash, oversized on purpose.", imageUrl: null, likes: 455, comments: 19, createdAt: "2026-11-21T08:20:00Z" },
];
