export type State = 'registered' | 'active' | 'draining' | 'terminated';

export interface SupplierConfig {
  id: string;
  name: string;
  type: 'internal' | 'third-party';
  capabilities: string[];
  provenance: {
    origin: string;
    issuer?: string;
  };
  initialState: State;
}
