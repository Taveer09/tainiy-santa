export type ProductPreviewData = {
  url: string;
  title: string | null;
  imageUrl: string | null;
  priceMinor: number | null;
  currency: string | null;
  store: string | null;
};

export type ProductPreviewResult =
  | { status: "found"; product: ProductPreviewData }
  | { status: "empty" | "unavailable" };
