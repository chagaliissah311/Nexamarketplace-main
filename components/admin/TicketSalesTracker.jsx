import { useEffect, useState } from "react";
import { UserIcon } from "lucide-react";

export default function TicketSalesTracker() {
  const [loading, setLoading] = useState(true);
  const [ticketEvents, setTicketEvents] = useState([]);
  const [error, setError] = useState(null);

  const fetchTicketEvents = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/products?type=IN_PERSON_SESSION");
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const data = await res.json();

      // ✅ Guard against missing or invalid products
      const products = Array.isArray(data?.products) ? data.products : [];

      const formattedEvents = products.map(product => ({
        id: product.id,
        name: product.name,
        eventDate: product.eventDate ? new Date(product.eventDate) : null,
        maxCapacity: product.maxCapacity || 0,
        ticketsSold: product.ticketsSold || 0,
        availableTickets: (product.maxCapacity || 0) - (product.ticketsSold || 0),
        progress: product.maxCapacity > 0 
          ? (product.ticketsSold / product.maxCapacity) * 100 
          : 0,
        isAvailable: product.isAvailable,
        category: product.category
      }));

      setTicketEvents(formattedEvents);
    } catch (err) {
      console.error("Failed to fetch ticket events:", err);
      setError("Failed to load ticket sales data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTicketEvents();
  }, []);

  if (loading) {
    return <div className="text-center py-8">Loading ticket sales data...</div>;
  }

  if (error) {
    return <div className="text-center text-red-500 py-8">{error}</div>;
  }

  if (ticketEvents.length === 0) {
    return <div className="text-center text-gray-500 py-8">No theatre performances found</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Ticket Sales Performance</h2>
        <button 
          onClick={fetchTicketEvents}
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-md text-slate-600 hover:bg-slate-50 transition"
        >
          Refresh
        </button>
      </div>
      
      <div className="space-y-4">
        {ticketEvents.map((event) => (
          <div 
            key={event.id} 
            className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h3 className="font-medium text-lg">{event.name}</h3>
                {event.eventDate && (
                  <p className="text-sm text-slate-500">
                    <span className="font-medium">Event Date:</span> 
                    {event.eventDate.toLocaleString()}
                  </p>
                )}
                <p className="text-sm text-slate-600">
                  <span className="font-medium">Category:</span> 
                  {event.category}
                </p>
              </div>
              
              <div className="text-right space-y-2">
                <div className="flex items-center space-x-2">
                  <UserIcon className="h-5 w-5 text-blue-500" />
                  <span className="font-medium">{event.availableTickets}</span> 
                  <span className="text-slate-500">tickets left</span>
                </div>
                
                <div className="w-full bg-slate-200 rounded-full h-2.5 mb-1">
                  <div 
                    className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" 
                    style={{ width: `${event.progress}%` }}
                  ></div>
                </div>
                
                <div className="text-xs text-slate-500 flex justify-between">
                  <span>{event.ticketsSold} sold</span>
                  <span>{event.maxCapacity} capacity</span>
                </div>
                
                {!event.isAvailable && (
                  <span className="px-2 py-0.5 text-xs bg-red-100 text-red-800 rounded">
                    Sold Out
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
