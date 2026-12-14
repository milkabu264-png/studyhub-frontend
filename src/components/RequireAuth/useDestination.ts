import { useLocation } from "react-router-dom";

export function useDestination() {
  const from = useLocation().state?.from;
  return typeof from === "string" && (from === "/coworking" || from.startsWith("/coworking/")) ? from : "/";
}
