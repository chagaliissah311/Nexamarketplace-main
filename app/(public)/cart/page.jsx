"use client";
import Counter from "@/components/Counter";
import OrderSummary from "@/components/OrderSummary";
import PageTitle from "@/components/PageTitle";
import { deleteItemFromCart, clearCart } from "@/lib/features/cart/cartSlice";
import { Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";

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
  const [paymentMethod, setPaymentMethod] = useState("COD"); // default choice
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

   const createCartArray = async () => {
    if (Object.keys(cartItems).length === 0) {
      setCartArray([]);
      setTotalPrice(0);
      return;
    }

    setLoading(true);
    const tempCartArray = [];
    // 1. ✅ Initialize a local number accumulator variable
    let calculatedTotal = 0; 

    try {
      for (const [productId, quantity] of Object.entries(cartItems)) {
        try {
          const res = await fetch(`/api/product/retrieve?id=${encodeURIComponent(productId)}`);
          if (!res.ok) {
            console.error(`Failed to fetch product ${productId}: ${res.status}`);
            continue;
          }

          const text = await res.text();
          let data = {};
          try {
            data = JSON.parse(text);
          } catch (e) {
            console.error(`Failed to parse product ${productId} JSON:`, e, "Raw:", text);
            toast.error("Invalid product data received.");
            continue;
          }

          if (res.ok && data.product) {
            const product = data.product;
            tempCartArray.push({
              ...product,
              quantity: quantity,
            });
            
            // 2. ✅ Add to the local tracking variable instead of updating the state loop
            calculatedTotal += product.price * quantity;
          }
        } catch (error) {
          console.error(`Error fetching product ${productId}:`, error);
          continue;
        }
      }
    } finally {
      setLoading(false);
    }

    // 3. ✅ Commit both final states exactly once, avoiding compounding loop errors
    setTotalPrice(Math.round(calculatedTotal));
    setCartArray(tempCartArray);
  };


  const handleDeleteItemFromCart = (productId) => {
    dispatch(deleteItemFromCart({ productId }));
  };

  const handleCreateOrder = async (checkoutRequestId, orderDataOverrides = {}) => {
    if (!mpesaPhone && paymentMethod === "MPESA") {
      toast.error("Please enter your M-Pesa phone number.");
      return;
    }

    setIsProcessing(true);
    try {
      const orderItems = cartArray.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
      }));

      const basePayload = {
        items: orderItems,
        paymentMethod: paymentMethod,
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
        console.error("Failed to parse API response:", err, "Raw text:", text);
        toast.error("Server returned invalid data. Please try again later.");
        return;
      }

      if (res.ok) {
        toast.success("Order created successfully!");
        dispatch(clearCart());
        router.push("/orders");
      } else {
        toast.error(data.error || "Failed to create order");
      }
    } catch (error) {
      console.error("Order creation error:", error);
      toast.error("A server communication error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMpesaCheckout = async (orderDataOverrides = {}) => {
    if (!mpesaPhone) {
      toast.error("Please enter your M-Pesa phone number.");
      return;
    }

    setIsProcessing(true);
    try {
      const res = await fetch("/api/stkpush", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: mpesaPhone,
          amount: Math.round(totalPrice),
        }),
      });

      let result = {};
      try {
        result = await res.json();
      } catch (err) {
        console.error("Failed to parse STK response:", err);
        toast.error("Invalid STK response from server.");
        return;
      }

      if (result.success) {
        toast.success("Prompt sent! Check your phone to enter your M-Pesa PIN.");
        await handleCreateOrder(result.data?.CheckoutRequestID, orderDataOverrides);
      } else {
        toast.error("STK Push initialization failed. Check your API logs.");
      }
    } catch (error) {
      console.error("M-Pesa error:", error);
      toast.error("A server communication error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    createCartArray();
  }, [cartItems]);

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
            onMpesaPay={handleMpesaCheckout}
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

