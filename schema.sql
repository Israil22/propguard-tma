-- Актуальная схема PropGuard (без удаления существующих данных)

CREATE TABLE IF NOT EXISTS user_plans (
    user_id TEXT PRIMARY KEY,
    plan TEXT NOT NULL DEFAULT 'trial',
    slots_limit INTEGER NOT NULL DEFAULT 1,
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prop_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    platform TEXT DEFAULT 'mt5',
    phase TEXT DEFAULT 'Phase 1',
    name TEXT NOT NULL,
    account_number TEXT,
    api_server TEXT,
    api_key TEXT,
    api_secret TEXT,
    auto_close_enabled BOOLEAN DEFAULT TRUE,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 10000,
    equity NUMERIC(12, 2) NOT NULL DEFAULT 10000,
    daily_pnl NUMERIC(12, 2) DEFAULT 0,
    current_daily_pnl NUMERIC(12, 2) DEFAULT 0,
    max_daily_loss NUMERIC(12, 2) NOT NULL DEFAULT 500,
    is_locked BOOLEAN DEFAULT FALSE,
    limit_edit_used BOOLEAN DEFAULT FALSE,
    status TEXT DEFAULT 'active',
    last_synced_at TIMESTAMP WITH TIME ZONE,
    sync_error TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trade_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID REFERENCES prop_accounts(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'LONG',
    pnl NUMERIC(12, 2) NOT NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trial_used_accounts (
    account_number TEXT PRIMARY KEY,
    used_by_user_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prop_accounts_user ON prop_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_trade_logs_account_date ON trade_logs(account_id, created_at DESC);ы