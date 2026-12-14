import { MongoClient } from 'mongodb'
import { limits } from '../shared/protocol.ts'
import type { Message } from '../shared/protocol.ts'

export type Store = {
  add(room: string, message: Message): Promise<void>
  /** The latest messages, oldest first. */
  recent(room: string): Promise<Message[]>
  close(): Promise<void>
}

export function memoryStore(): Store {
  const rooms = new Map<string, Message[]>()
  return {
    async add(room, message) {
      rooms.set(room, [...(rooms.get(room) ?? []), message].slice(-limits.history))
    },
    async recent(room) {
      return rooms.get(room) ?? []
    },
    async close() {},
  }
}

export async function mongoStore(uri: string): Promise<Store> {
  const client = await new MongoClient(uri).connect()
  const messages = client.db().collection<Message & { room: string }>('messages')
  await messages.createIndex({ room: 1, at: -1 })
  return {
    async add(room, message) {
      await messages.insertOne({ room, ...message })
    },
    async recent(room) {
      const found = await messages
        .find({ room }, { projection: { _id: 0, room: 0 } })
        .sort({ at: -1 })
        .limit(limits.history)
        .toArray()
      return (found as Message[]).reverse()
    },
    close: () => client.close(),
  }
}
