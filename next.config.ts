import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_PDF_READER: process.env.VERCEL ? "browser" : process.env.NEXT_PUBLIC_PDF_READER ?? "native",
  },
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/cv-ocr": ["./workers/ocr/cv_ocr.py", "./workers/ocr/ocr_primitives.py"],
  },
};

export default nextConfig;
