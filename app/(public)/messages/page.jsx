'use client'
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import clientLogger from '@/lib/clientLogger'
import { Search, Send, ChevronLeft } from "lucide-react"
import Loading from "@/components/Loading"
import { format } from "date-fns"
import { useUser } from "@clerk/nextjs"

export default function Messages() {
  const { user, isLoaded } = useUser()
  const currentUserId = user?.id
  const [conversations, setConversations] = useState([])
  const [activeStore, setActiveStore] = useState(null)
  const [active, setActive] = useState(null)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState("")
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [loadError, setLoadError] = useState("")
  const router = useRouter()

  const fetchConversations = async () => {
    setLoading(true)
    setLoadError("")
    try {
      const res = await fetch("/api/messages", { cache: "no-store" })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `Failed to load conversations (${res.status})`)
      setConversations(data.conversations || [])
      setActiveStore(data.activeStore || null)
    } catch (error) {
      setLoadError(error.message || "Failed to load conversations")
      clientLogger.error("Failed to load conversations")
    } finally {
      setLoading(false)
    }
  }

  const openConversation = async (conv) => {
    setActive(conv)
    setLoadError("")
    const previousMessages = messages
    try {
      const res = await fetch(`/api/messages/${conv.id}`, { cache: "no-store" })
      const data = await res.json()
      if (!res.ok || !data?.conversation) {
        setLoadError(data?.error || `Failed to load messages (${res.status})`)
        return
      }
      setMessages(data.conversation.messages || [])
    } catch (err) {
      clientLogger.error("Failed to load messages:", err)
      setMessages(previousMessages)
      setLoadError("Network error while loading messages")
    }
  }

  const sendMessage = async () => {
    if (!text.trim() || !active || !currentUserId) return
    setSending(true)
    try {
      const isBuyer = active.buyerId === currentUserId
      const body = {
        productId: active.productId,
        subject: active.subject,
        body: text,
      }
      if (isBuyer) {
        body.buyerId = currentUserId
        body.vendorId = active.vendorId
      } else {
        body.buyerId = active.buyerId
        body.vendorId = active.vendorId
      }

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        const data = await res.json()
        setMessages((prev) => [...prev, data.message])
        setText("")
      } else {
        const data = await res.json().catch(() => ({}))
        setLoadError(data?.error || `Failed to send message (${res.status})`)
      }
    } catch (error) {
      setLoadError(error.message || "Network error while sending message")
      clientLogger.error("Failed to send message")
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    if (currentUserId) {
      fetchConversations()
    } else if (isLoaded) {
      setLoading(false)
    }
  }, [currentUserId, isLoaded])

  useEffect(() => {
    if (!currentUserId) return undefined

    const refresh = async () => {
      try {
        const conversationsResponse = await fetch("/api/messages", { cache: "no-store" })
        if (conversationsResponse.ok) {
          const data = await conversationsResponse.json()
          setConversations(data.conversations || [])
          setActiveStore(data.activeStore || null)
        }

        if (active?.id) {
          const threadResponse = await fetch(`/api/messages/${active.id}`, { cache: "no-store" })
          if (threadResponse.ok) {
            const data = await threadResponse.json()
            setMessages(data.conversation?.messages || [])
          }
        }
      } catch {
        // Keep the last successful inbox state during temporary network failures.
      }
    }

    const interval = window.setInterval(refresh, 30000)
    return () => window.clearInterval(interval)
  }, [currentUserId, active?.id])

  if (loading) return <Loading />

  if (!currentUserId) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold text-slate-800">Sign in to view messages</h1>
      <p className="text-sm text-slate-500">Contact vendors and manage your conversations from one inbox.</p>
      <button onClick={() => router.push("/sign-in")} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
        Sign in
      </button>
    </div>
  )

  if (loadError && conversations.length === 0) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-semibold text-slate-800">Messages unavailable</h1>
      <p className="text-sm text-red-600">{loadError}</p>
      <button onClick={fetchConversations} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
        Try again
      </button>
    </div>
  )

  return (
    <div className="min-h-[70vh] mx-6">
      <div className="max-w-6xl mx-auto my-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-x divide-slate-200">
            {/* Sidebar */}
            <div className="md:col-span-1 border-r border-slate-200 bg-slate-50/50">
              <div className="p-4 border-b border-slate-200">
                <h1 className="text-lg font-semibold text-slate-800">Messages</h1>
                <p className="text-xs text-gray-400">
                  {activeStore ? `Workspace: ${activeStore.name}` : "Conversations"}
                </p>
              </div>
              <div className="divide-y divide-slate-100 max-h-[70vh] overflow-y-auto">
                {conversations.length === 0 ? (
                  <p className="text-xs text-gray-400 p-4">No conversations yet. Contact a vendor to start.</p>
                ) : (
                  conversations.map((conv) => {
                    const partner = conv.buyerId === currentUserId ? conv.vendor : conv.buyer
                    const last = conv.messages?.[0]
                    const unread = last && last.senderId !== currentUserId && !last.read
                    const isActive = active?.id === conv.id
                    return (
                      <button
                        key={conv.id}
                        onClick={() => openConversation(conv)}
                        className={`w-full text-left p-4 hover:bg-white transition ${isActive ? "bg-white border-l-2 border-green-500" : ""}`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <p className="text-sm font-medium text-slate-800 truncate">
                            {partner?.name || "Unknown"}
                          </p>
                          {last && (
                            <span className="text-[10px] text-gray-400 whitespace-nowrap">
                              {format(new Date(last.createdAt), "dd MMM")}
                            </span>
                          )}
                        </div>
                        {last && (
                          <p className="text-xs text-gray-500 truncate mt-0.5">
                            {last.senderId === currentUserId ? "You: " : ""}
                            {last.body}
                          </p>
                        )}
                        {unread && <span className="inline-block mt-1 w-2 h-2 rounded-full bg-green-500" />}
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {/* Chat area */}
            <div className="md:col-span-2 flex flex-col min-h-[60vh]">
              {!active ? (
                <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                  <div className="text-center">
                    <Search size={36} className="mx-auto mb-3 text-slate-300" />
                    <p>Select a conversation to read messages</p>
                  </div>
                </div>
              ) : loadError ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
                    <p className="font-medium">{loadError}</p>
                    <button
                      onClick={() => openConversation(active)}
                      className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="p-4 border-b border-slate-200 flex items-center gap-3">
                    <button onClick={() => router.back()} className="md:hidden mr-2">
                      <ChevronLeft size={20} />
                    </button>
                    <div>
                      <p className="font-medium text-slate-800">
                        {(active.buyerId === currentUserId ? active.vendor?.name : active.buyer?.name) || "Conversation"}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
                    {messages.map((msg) => {
                      const isMine = msg.senderId === currentUserId
                      return (
                        <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                              isMine ? "bg-green-600 text-white rounded-br-none" : "bg-white border border-slate-200 text-slate-800 rounded-bl-none"
                            }`}
                          >
                            <p>{msg.body}</p>
                            <p className={`text-[10px] mt-1 ${isMine ? "text-green-100" : "text-gray-400"}`}>
                              {msg.createdAt ? format(new Date(msg.createdAt), "dd MMM HH:mm") : ""}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="p-4 border-t border-slate-200 bg-white">
                    {loadError && <p className="mb-2 text-xs text-red-600">{loadError}</p>}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                        placeholder="Type a message..."
                        className="flex-1 border border-slate-200 rounded-full px-4 py-2 text-sm outline-none focus:border-slate-300"
                      />
                      <button
                        onClick={sendMessage}
                        disabled={!text.trim() || sending}
                        className="px-4 py-2 bg-green-600 text-white rounded-full disabled:opacity-50"
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
