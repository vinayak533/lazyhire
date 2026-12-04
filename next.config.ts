import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@libsql/client",
    "libsql",
    "pdf-parse",
    "mammoth",
    "adm-zip",
    "@huggingface/transformers",
  ],
  outputFileTracingIncludes: {
    "/api/career-tutor/*": ["./data/models/**/*"],
  },
  // Serverless hosts such as Netlify cap a function at 250 MB. onnxruntime-node
  // alone is over 200 MB (it ships Windows, macOS and Linux builds), and the
  // embedding model it runs lives in ./data, which is not deployed. Leaving it
  // out keeps the server bundle small; the career tutor already falls back to
  // keyword search when embeddings cannot load.
  outputFileTracingExcludes: {
    "*": [
      "node_modules/onnxruntime-node/**",
      "node_modules/onnxruntime-web/**",
      "node_modules/@huggingface/transformers/**",
      "node_modules/@img/sharp-win32*/**",
      "node_modules/@img/sharp-darwin*/**",
      "node_modules/@libsql/win32*/**",
      "node_modules/@libsql/darwin*/**",
    ],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains",
                },
              ]
            : []),
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
          // The Content-Security-Policy is set per request in proxy.ts, which is
          // where the script nonce is generated.
        ],
      },
    ];
  },
};

export default nextConfig;
