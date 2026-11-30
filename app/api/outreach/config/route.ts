import { NextResponse } from "next/server"
import { getCloudApiStatus } from "@/lib/outreach/cloud-api"

export async function GET() {
  return NextResponse.json({
    cloudApi: getCloudApiStatus(),
    extension: {
      contractVersion: "extension-handoff-v1",
      supported: true,
      mode: "Export/Import Handoff (No automated unsolicited dispatch)",
    },
  })
}
