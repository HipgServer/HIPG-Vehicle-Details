import { VehicleWorkflowClient } from "@/components/driver/VehicleWorkflowClient";

export default async function VehicleTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <VehicleWorkflowClient token={token} />;
}

