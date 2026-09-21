import { useEffect, useState } from "react";
import { currentTier, subscribeLicense, type LicenseTier } from "../license";

export function useLicenseTier(): LicenseTier {
  const [tier, setTier] = useState<LicenseTier>("free");
  useEffect(() => {
    void currentTier().then(setTier);
    return subscribeLicense(() => {
      void currentTier().then(setTier);
    });
  }, []);
  return tier;
}
