import { useEffect, useState } from "react";

export function useOfferExpired(expiresAt?: number) {
  const [expiredAt, setExpiredAt] = useState<number>();

  useEffect(() => {
    if (expiresAt === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const delay = expiresAt - Date.now();
      if (delay <= 0) setExpiredAt(expiresAt);
      else timer = setTimeout(check, Math.min(delay, 2_147_483_647));
    };
    check();
    return () => clearTimeout(timer);
  }, [expiresAt]);

  return expiresAt !== undefined && expiredAt === expiresAt;
}
