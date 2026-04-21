import fs from 'node:fs';

interface AuditResult {
  supplierId: string;
  policy: string;
  status: 'pass' | 'fail';
  message: string;
}

/**
 * Audit a supplier XML config against fare-policy policies.
 * Reads the supplier file and evaluates each applicable policy.
 */
export function auditSupplier(supplierPath: string, policiesDir: string): AuditResult[] {
  const supplierXml = fs.readFileSync(supplierPath, 'utf8');
  const results: AuditResult[] = [];

  const idMatch = supplierXml.match(/id="([^"]+)"/);
  const supplierId = idMatch ? idMatch[1] : 'unknown';

  const typeMatch = supplierXml.match(/<type>([^<]+)<\/type>/);
  const supplierType = typeMatch ? typeMatch[1] : 'unknown';

  // --- pci-core: capabilities required ---
  const hasCaps = /<capabilities>[\s\S]*<capability>[^<]+<\/capability>[\s\S]*<\/capabilities>/.test(supplierXml);
  results.push({
    supplierId,
    policy: 'pci-core',
    status: hasCaps ? 'pass' : 'fail',
    message: hasCaps
      ? 'Supplier declares capabilities'
      : 'Supplier missing required <capabilities> declaration',
  });

  // --- provenance: third-party suppliers need origin + issuer ---
  if (supplierType === 'third-party') {
    const hasOrigin = /<provenance>[\s\S]*<origin>[^<]+<\/origin>[\s\S]*<\/provenance>/.test(supplierXml);
    results.push({
      supplierId,
      policy: 'provenance',
      status: hasOrigin ? 'pass' : 'fail',
      message: hasOrigin
        ? 'Third-party supplier declares provenance origin'
        : 'Third-party supplier missing required <origin> in <provenance>',
    });

    const hasIssuer = /<provenance>[\s\S]*<issuer>[^<]+<\/issuer>[\s\S]*<\/provenance>/.test(supplierXml);
    results.push({
      supplierId,
      policy: 'provenance (PLAT-2847)',
      status: hasIssuer ? 'pass' : 'fail',
      message: hasIssuer
        ? 'Third-party supplier declares provenance issuer'
        : 'Third-party supplier missing required <issuer> in <provenance> (added by PLAT-2847)',
    });
  }

  return results;
}
