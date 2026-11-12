CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

    role TEXT NOT NULL
        CHECK (role IN ('student', 'parent', 'switch')),

    first_name TEXT,
    last_name TEXT,
    full_name TEXT,

    grade TEXT,
    school TEXT,
    stream TEXT,
    stream_code TEXT,

    avatar_url TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
