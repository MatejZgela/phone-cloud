export function isEdgeFailoverMode(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document
      .querySelector('meta[name="phone-cloud-failover"]')
      ?.getAttribute("content") === "true"
  );
}

export function isEdgeFailoverDrill(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document
      .querySelector('meta[name="phone-cloud-failover-drill"]')
      ?.getAttribute("content") === "true"
  );
}
