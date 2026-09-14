"use client";
import Counter from "@/components/Counter";
import OrderSummary from "@/components/OrderSummary";
import PageTitle from "@/components/PageTitle";
import { deleteItemFromCart, clearCart } from "@/lib/features/cart/cartSlice";
import { Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import clientLogger from '@/lib/clientLogger'
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { checkoutDestination } from "@/lib/checkoutDestination";

import { useRouter } from "next/navigation"; // ✅ import

export default function Cart() {
  const router = useRouter(); // ✅ define router here

  const currency = process.env.NEXT_PUBLIC_CURRENCY_SYMBOL || "kshs";
  const { cartItems } = useSelector((state) => state.cart);
  const dispatch = useDispatch();

  const [cartArray, setCartArray] = useState([]);
  const [totalPrice, setTotalPrice] = useState(0);
  const [loading, setLoading] = useState(false);

  // ➕ New States for M-Pesa Integration
  const [paymentMethod, setPaymentMethod] = useState("PESAPAL");
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePesapalCheckout = async (orderData = {}) => {
    setIsProcessing(true);
    try {
      const orderDataResult = await handleCreateOrder(undefined, { ...orderData, paymentMethod: "PESAPAL", paymentPhone: mpesaPhone }, {
        redirectOnSuccess: false,
        clearCartOnSuccess: false,
        successMessage: "",
        manageProcessing: false,
      });
      const orders = orderDataResult?.orders || [];
      if (orders.length === 0) return;

      const response = await fetch("/api/pesapal/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: orders.map((order) => order.id), phone: mpesaPhone }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.redirectUrl) {
        toast.error(result.error || "Pesapal checkout could not be started.");
        return;
      }

      dispatch(clearCart());
      window.location.assign(result.redirectUrl);
    } catch (error) {
      clientLogger.error("Pesapal checkout error:", error);
      toast.error("A server communication error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMpesaCheckout = async (orderData = {}) => {
    setIsProcessing(true);
    try {
      const orderDataResult = await handleCreateOrder(undefined, { ...orderData, paymentMethod: "MPESA", paymentPhone: mpesaPhone }, {
        redirectOnSuccess: false,
        clearCartOnSuccess: false,
        successMessage: "",
        manageProcessing: false,
      });
      const orders = orderDataResult?.orders || [];
      if (orders.length === 0) return;

      const response = await fetch("/api/stkpush", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(totalPrice),
          phone: mpesaPhone,
          orderIds: orders.map((order) => order.id),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        toast.error(result.error || "M-Pesa checkout could not be started.");
        return;
      }

      toast.success("M-Pesa payment prompt sent. Complete the payment on your phone.");
      dispatch(clearCart());
      router.push(checkoutDestination(orders, cartArray));
    } catch (error) {
      clientLogger.error("M-Pesa checkout error:", error);
      toast.error("A server communication error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayHeroCheckout = async (orderData = {}) => {
    setIsProcessing(true);
    try {
      const orderDataResult = await handleCreateOrder(undefined, { ...orderData, paymentMethod: "PAYHERO", paymentPhone: mpesaPhone }, {
        redirectOnSuccess: false, clearCartOnSuccess: false, successMessage: "", manageProcessing: false,
      });
      const orders = orderDataResult?.orders || [];
      if (orders.length === 0) return;
      const response = await fetch("/api/payhero/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: orders.map((order) => order.id), phone: mpesaPhone }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.redirectUrl) {
        toast.error(result.error || "PayHero checkout could not be started.");
        return;
      }
      dispatch(clearCart());
      window.location.assign(result.redirectUrl);
    } catch (error) {
      clientLogger.error("PayHero checkout error:", error);
      toast.error("A server communication error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

   const createCartArray = useCallback(async () => {
     if (Object.keys(cartItems).length === 0) {
       setCartArray([]);
       setTotalPrice(0);
       return;
     }

     setLoading(true);
     const productIds = Object.keys(cartItems);

     try {
       const res = await fetch("/api/product/bulk", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({ productIds }),
       });

       if (!res.ok) {
         throw new Error(`Bulk fetch failed: ${res.status}`);
       }

       const data = await res.json();
       const productsById = data.products || {};

       const tempCartArray = [];
       let calculatedTotal = 0;

       for (const [productId, quantity] of Object.entries(cartItems)) {
         const product = productsById[productId];
         if (!product) continue;

         tempCartArray.push({
           ...product,
           quantity,
         });
         calculatedTotal += product.price * quantity;
       }

       setTotalPrice(Math.round(calculatedTotal));
       setCartArray(tempCartArray);
      } catch (error) {
       clientLogger.error("Error fetching cart products:", error);
       toast.error("Failed to load cart items.");
     } finally {
       setLoading(false);
     }
   }, [cartItems]);


  const handleDeleteItemFromCart = (productId) => {
    dispatch(deleteItemFromCart({ productId }));
  };

  const handleCreateOrder = async (checkoutRequestId, orderDataOverrides = {}, options = {}) => {
    const {
      redirectOnSuccess = true,
      clearCartOnSuccess = true,
      successMessage = "Order created successfully!",
      manageProcessing = true,
    } = options;

    if (!mpesaPhone && paymentMethod === "PESAPAL") {
      toast.error("Please enter your payment phone number.");
      return null;
    }

    if (manageProcessing) setIsProcessing(true);
    try {
      const orderItems = cartArray.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
      }));

      const basePayload = {
        items: orderItems,
        paymentMethod: paymentMethod,
        paymentPhone: mpesaPhone || undefined,
        checkoutRequestId: checkoutRequestId || undefined,
        ...orderDataOverrides,
      };

      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(basePayload),
      });

      const text = await res.text();
      let data = {};
      try {
        data = JSON.parse(text);
      } catch (err) {
        clientLogger.error("Failed to parse API response:", err, "Raw text:", text);
        toast.error("Server returned invalid data. Please try again later.");
        return;
      }

      if (res.ok) {
        if (successMessage) toast.success(successMessage);
        if (clearCartOnSuccess) dispatch(clearCart());
        if (redirectOnSuccess) router.push("/orders");
        return data;
      } else {
        toast.error(data.error || "Failed to create order");
        return null;
      }
    } catch (error) {
      clientLogger.error("Order creation error:", error);
      toast.error("A server communication error occurred.");
      return null;
    } finally {
      if (manageProcessing) setIsProcessing(false);
    }
  };

  useEffect(() => {
    createCartArray();
  }, [cartItems, createCartArray]);

  if (loading && cartArray.length === 0) {
    return (
      <div className="min-h-[80vh] mx-6 flex items-center justify-center text-slate-400">
        <h1 className="text-2xl sm:text-4xl font-semibold">Loading cart...</h1>
      </div>
    );
  }

  return cartArray.length > 0 ? (
    <div className="min-h-screen mx-6 text-slate-800">
      <div className="max-w-7xl mx-auto ">
        <PageTitle heading="My Cart" text="items in your cart" linkText="Add more" />

        <div className="flex items-start justify-between gap-5 max-lg:flex-col">
          <table className="w-full max-w-4xl text-slate-600 table-auto">
            <thead>
              <tr className="max-sm:text-sm">
                <th className="text-left">Product</th>
                <th>Quantity</th>
                <th>Total Price</th>
                <th className="max-md:hidden">Remove</th>
              </tr>
            </thead>
            <tbody>
              {cartArray.map((item, index) => (
                <tr key={index} className="space-x-2">
                  <td className="flex gap-3 my-4">
                    <div className="flex gap-3 items-center justify-center bg-slate-100 size-18 rounded-md">
                      {item.images?.[0] && (
                        <Image
                          src={item.images[0]}
                          className="h-14 w-auto"
                          alt={item.name || "Product image"}
                          width={45}
                          height={45}
                        />
                      )}
                    </div>
                    <div>
                      <p className="max-sm:text-sm">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.category}</p>
                      <p>{currency}{item.price}</p>
                    </div>
                  </td>
                  <td className="text-center">
                    <Counter productId={item.id} />
                  </td>
                  <td className="text-center">
                    {currency}{(item.price * item.quantity).toLocaleString()}
                  </td>
                  <td className="text-center max-md:hidden">
                    <button
                      onClick={() => handleDeleteItemFromCart(item.id)}
                      className=" text-red-500 hover:bg-red-50 p-2.5 rounded-full active:scale-95 transition-all"
                    >
                      <Trash2Icon size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <OrderSummary
            totalPrice={totalPrice}
            items={cartArray}
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            mpesaPhone={mpesaPhone}
            setMpesaPhone={setMpesaPhone}
            isProcessing={isProcessing}
            onPesapalPay={handlePesapalCheckout}
            onMpesaPay={handleMpesaCheckout}
            onPayHeroPay={handlePayHeroCheckout}
            onCreateOrder={handleCreateOrder}
          />
        </div>
      </div>
    </div>
  ) : (
    <div className="min-h-[80vh] mx-6 flex items-center justify-center text-slate-400">
      <h1 className="text-2xl sm:text-4xl font-semibold">Your cart is empty</h1>
    </div>
  );
}
