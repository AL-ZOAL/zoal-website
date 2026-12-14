import { Router } from 'express';
import { authenticateRequest, requireRole } from '../backend/security.ts';
import { getSupabaseClient } from './supabase.ts';
import { DEFAULT_SHIPPING_RULES, resolveShippingOptions, mockShipmentsDb } from './shipping.ts';

const router = Router();
const adminRoles = requireRole(['admin', 'staff', 'manager', 'owner']);
const ALLOWED_PROVIDERS = ['local', 'smsa', 'aramex', 'spl', 'dhl'];

// The shipping rules table is not present in every environment. When the
// database is unavailable the panel still works on a seeded in-memory copy.
let memoryRules: any[] | null = null;

function ruleToRow(rule: any) {
  return {
    id: rule.id || `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: rule.name,
    country: rule.country || 'Saudi Arabia',
    city: rule.city,
    district: rule.district || '*',
    postal_code: rule.postal_code || '*',
    delivery_method: rule.delivery_method,
    shipping_provider: rule.shipping_provider,
    shipping_fee: Number(rule.shipping_fee),
    currency: rule.currency || 'SAR',
    smsa_allowed: rule.smsa_allowed !== false,
    active: rule.active !== false,
    priority: Number(rule.priority) || 1,
    free_shipping_threshold:
      rule.free_shipping_threshold !== undefined && rule.free_shipping_threshold !== null
        ? Number(rule.free_shipping_threshold)
        : 500,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

function seededRules() {
  if (!memoryRules) {
    memoryRules = DEFAULT_SHIPPING_RULES.map((r: any) => ruleToRow({ ...r, free_shipping_threshold: 500 }));
  }
  return memoryRules;
}

async function readRules(): Promise<{ rules: any[]; persisted: boolean }> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('zoal_shipping_rules')
        .select('*')
        .order('priority', { ascending: false });
      if (!error) {
        if (data && data.length > 0) return { rules: data, persisted: true };
        const toInsert = DEFAULT_SHIPPING_RULES.map((r: any) => ruleToRow({ ...r, free_shipping_threshold: 500 }));
        const { error: seedError } = await supabase.from('zoal_shipping_rules').insert(toInsert);
        if (!seedError) {
          const { data: seeded } = await supabase
            .from('zoal_shipping_rules')
            .select('*')
            .order('priority', { ascending: false });
          return { rules: seeded && seeded.length ? seeded : toInsert, persisted: true };
        }
      }
    } catch {
      // Fall through to the in-memory copy.
    }
  }
  return { rules: seededRules(), persisted: false };
}

// Public: checkout asks for the delivery options of one address.
router.post('/options', async (req, res) => {
  try {
    const { country, city, district, postal_code, subtotal } = req.body || {};
    const options = await resolveShippingOptions({
      country,
      city,
      district,
      postal_code,
      subtotal: Number(subtotal) || 0
    });
    return res.json({ success: true, options });
  } catch (err: any) {
    console.error('Error resolving shipping options:', err?.message || err);
    return res.status(500).json({ error: 'Failed to resolve shipping options.' });
  }
});

router.get('/rules', authenticateRequest, adminRoles, async (_req, res) => {
  try {
    const { rules, persisted } = await readRules();
    return res.json({ success: true, rules, persisted });
  } catch (err: any) {
    console.error('Error fetching shipping rules:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to retrieve shipping rules.' });
  }
});

router.post('/rules', authenticateRequest, adminRoles, async (req, res) => {
  const rule = req.body?.rule;
  if (!rule || !rule.name || !rule.city || !rule.delivery_method || !rule.shipping_provider) {
    return res.status(400).json({ error: 'Missing required rule parameters.' });
  }
  if (Number(rule.shipping_fee) < 0 || Number.isNaN(Number(rule.shipping_fee))) {
    return res.status(400).json({ error: 'Invalid shipping fee.' });
  }
  if (!ALLOWED_PROVIDERS.includes(rule.shipping_provider)) {
    return res.status(400).json({ error: `Invalid provider. Must be one of: ${ALLOWED_PROVIDERS.join(', ')}` });
  }
  const ruleData = ruleToRow(rule);
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('zoal_shipping_rules').insert(ruleData);
      if (!error) return res.json({ success: true, rule: ruleData, persisted: true });
    } catch {
      // Fall back to memory below.
    }
  }
  seededRules().unshift(ruleData);
  return res.json({ success: true, rule: ruleData, persisted: false });
});

router.put('/rules/:id', authenticateRequest, adminRoles, async (req, res) => {
  const rule = req.body?.rule;
  if (!rule) return res.status(400).json({ error: 'Rule object is required.' });
  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const key of ['name', 'country', 'city', 'district', 'postal_code', 'delivery_method', 'shipping_provider', 'currency', 'smsa_allowed', 'active']) {
    if (rule[key] !== undefined) updateData[key] = rule[key];
  }
  if (rule.shipping_fee !== undefined) updateData.shipping_fee = Number(rule.shipping_fee);
  if (rule.priority !== undefined) updateData.priority = Number(rule.priority);
  if (rule.free_shipping_threshold !== undefined) {
    updateData.free_shipping_threshold = rule.free_shipping_threshold === null ? null : Number(rule.free_shipping_threshold);
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('zoal_shipping_rules').update(updateData).eq('id', req.params.id);
      if (!error) return res.json({ success: true, rule: { id: req.params.id, ...updateData }, persisted: true });
    } catch {
      // Fall back to memory below.
    }
  }
  const rules = seededRules();
  const index = rules.findIndex((r) => r.id === req.params.id);
  if (index >= 0) rules[index] = { ...rules[index], ...updateData };
  return res.json({ success: true, rule: { id: req.params.id, ...updateData }, persisted: false });
});

router.delete('/rules/:id', authenticateRequest, adminRoles, async (req, res) => {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('zoal_shipping_rules').delete().eq('id', req.params.id);
      if (!error) return res.json({ success: true, message: 'Shipping rule deleted successfully.', persisted: true });
    } catch {
      // Fall back to memory below.
    }
  }
  const rules = seededRules();
  const index = rules.findIndex((r) => r.id === req.params.id);
  if (index >= 0) rules.splice(index, 1);
  return res.json({ success: true, message: 'Shipping rule deleted successfully.', persisted: false });
});

router.post('/rules/test', authenticateRequest, adminRoles, async (req, res) => {
  try {
    const { country, city, district, postal_code, subtotal } = req.body || {};
    const options = await resolveShippingOptions({
      country: country || 'Saudi Arabia',
      city: city || '',
      district: district || '',
      postal_code: postal_code || '',
      subtotal: Number(subtotal) || 0
    });
    return res.json({ success: true, options });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to resolve test options.' });
  }
});

// Development helpers used by the Shipping tab tracking simulator.
router.get('/mock/list', (_req, res) => {
  res.json({ success: true, shipments: Array.from(mockShipmentsDb.values()) });
});

router.get('/mock/shipment/:id', (req, res) => {
  const shipment = mockShipmentsDb.get(req.params.id);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
  return res.json({ success: true, shipment });
});

router.post('/mock/advance', async (req, res) => {
  try {
    const { id } = req.body || {};
    const shipment: any = mockShipmentsDb.get(id);
    if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
    const sequence = ['Label Created', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered'];
    const nextIndex = Math.min(Math.max(sequence.indexOf(shipment.status) + 1, 0), sequence.length - 1);
    shipment.status = sequence[nextIndex];
    shipment.updated_at = new Date().toISOString();
    shipment.events = Array.isArray(shipment.events) ? shipment.events : [];
    shipment.events.push({ status: shipment.status, at: shipment.updated_at });
    mockShipmentsDb.set(id, shipment);
    return res.json({ success: true, shipment });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to advance shipment.' });
  }
});

export default router;
