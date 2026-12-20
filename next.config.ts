import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/cv-ocr": ["./lib/ocr/cv_ocr.py", "./lib/ocr/ocr_primitives.py"],
  },
};

export default nextConfig;
