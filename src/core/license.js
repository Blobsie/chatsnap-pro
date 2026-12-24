const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

export function isProUnlocked(storedLicense) {
  return Boolean(
    storedLicense &&
      storedLicense.valid === true &&
      typeof storedLicense.licenseKey === 'string' &&
      storedLicense.licenseKey.trim().length > 0
  );
}

export async function verifyGumroadLicense({
  productId,
  licenseKey,
  incrementUsesCount = true,
  fetchImpl = globalThis.fetch,
}) {
  const cleanKey = String(licenseKey || '').trim();
  const cleanProductId = String(productId || '').trim();

  if (!cleanKey) {
    return { valid: false, error: 'Please enter a Gumroad license key.' };
  }
  if (!cleanProductId) {
    return {
      valid: false,
      error: 'Store product_id is not configured yet. Follow PUBLISHING_GUIDE.md to set it.',
    };
  }
  if (typeof fetchImpl !== 'function') {
    return { valid: false, error: 'Network fetch API is unavailable.' };
  }

  const body = new URLSearchParams({
    product_id: cleanProductId,
    license_key: cleanKey,
    increment_uses_count: incrementUsesCount ? 'true' : 'false',
  });

  try {
    const res = await fetchImpl(GUMROAD_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.success !== true) {
      return {
        valid: false,
        error: data?.message || `Invalid license key (HTTP ${res.status}).`,
      };
    }

    const purchase = data.purchase || {};
    if (purchase.refunded) {
      return { valid: false, error: 'This purchase has been refunded.' };
    }
    if (purchase.chargebacked) {
      return { valid: false, error: 'This purchase was disputed/chargebacked.' };
    }
    if (purchase.subscription_cancelled_at) {
      return { valid: false, error: 'This subscription license has been cancelled.' };
    }

    return {
      valid: true,
      licenseKey: cleanKey,
      email: purchase.email || '',
      uses: Number(data.uses) || 1,
      verifiedAt: new Date().toISOString(),
      error: '',
    };
  } catch (err) {
    return {
      valid: false,
      error: `Unable to reach Gumroad verification server: ${err?.message || 'network error'}`,
    };
  }
}
