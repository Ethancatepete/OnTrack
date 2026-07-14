import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { createManualTask } from '@/features/tasks/create-manual-task';
import { createManualTaskSchema } from '@/features/tasks/task-schema';

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const body = await request.json();
    const task = await createManualTask(actor, createManualTaskSchema.parse(body));
    return NextResponse.json({ id: task._id.toString() }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid task input' }, { status: 400 });
  }
}