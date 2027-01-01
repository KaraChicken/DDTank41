import { createError, readBody, type H3Event } from 'h3'

/** Read a JSON object body and reject null, arrays, primitives, and missing bodies. */
export async function readObjectBody<T extends object>(event: H3Event, statusMessage: string): Promise<T> {
  const body = await readBody<unknown>(event)
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw createError({ statusCode: 400, statusMessage })
  }
  return body as T
}
