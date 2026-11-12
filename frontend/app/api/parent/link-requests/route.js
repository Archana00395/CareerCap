import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request) {
  try {
    const raw = await request.text();

    if (raw.length > 10000) {
      return NextResponse.json(
        { error: 'Request body is too large.' },
        { status: 413 }
      );
    }

    let body;

    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON.' },
        { status: 400 }
      );
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400 }
      );
    }

    const childEmail =
      typeof body.childEmail === 'string'
        ? body.childEmail.trim().toLowerCase()
        : '';

    const sharingLevel =
      body.sharingLevel ?? 'summary_only';

    if (
      !childEmail ||
      childEmail.length > 320 ||
      childEmail.indexOf('@') < 1 ||
      /\s/.test(childEmail)
    ) {
      return NextResponse.json(
        { error: 'Enter a valid student email address.' },
        { status: 400 }
      );
    }

    if (
      !['summary_only', 'full_results'].includes(sharingLevel)
    ) {
      return NextResponse.json(
        { error: 'Invalid sharing level.' },
        { status: 400 }
      );
    }

    const supabase = await getSupabaseServerClient();

    const { data, error: authError } =
      await supabase.auth.getUser();

    if (authError?.status >= 500) {
      throw authError;
    }

    if (authError || !data.user) {
      return NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401 }
      );
    }

    const { data: requestId, error } = await supabase.rpc(
      'create_parent_student_link_request',
      {
        p_child_email: childEmail,
        p_sharing_level: sharingLevel,
      }
    );

    if (error) {
      const message = (error.message || '').toLowerCase();

      if (message.includes('no registered student')) {
        return NextResponse.json(
          { error: 'No registered student found with this email.' },
          { status: 404 }
        );
      }

      if (
        message.includes('only parent accounts') ||
        message.includes('parent profile not found')
      ) {
        return NextResponse.json(
          { error: 'Only registered parent accounts can send requests.' },
          { status: 403 }
        );
      }

      if (
        message.includes('already') ||
        message.includes('pending') ||
        message.includes('unique')
      ) {
        return NextResponse.json(
          { error: 'A pending or active connection already exists.' },
          { status: 409 }
        );
      }

      if (
        message.includes('invalid') ||
        message.includes('cannot link')
      ) {
        return NextResponse.json(
          { error: 'Please check the submitted details.' },
          { status: 400 }
        );
      }

      if (message.includes('authentication required')) {
        return NextResponse.json(
          { error: 'Authentication required.' },
          { status: 401 }
        );
      }

      console.error('Parent link request failed:', error);

      return NextResponse.json(
        { error: 'Unable to create connection request.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Student connection request created successfully.',
        requestId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Parent link API error:', error);

    return NextResponse.json(
      { error: 'Internal server error.' },
      { status: 500 }
    );
  }
}
