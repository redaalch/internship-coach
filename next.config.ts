import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/cv-ocr": ["./workers/ocr/cv_ocr.py", "./workers/ocr/ocr_primitives.py"],
  },
};

export default nextConfig;
