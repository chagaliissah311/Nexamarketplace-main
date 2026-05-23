import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import next from "next";
import { NextResponse } from "next/server";


//create the store
export async function POST(request) {
    
    try {
     const { userId } = getAuth(request);
     //get the data from the form


const formData = await request.formData();
const name = formData.get("name");
const username = formData.get("username");
const description = formData.get("description");
const email = formData.get("email");
const contactNumber = formData.get("contactNumber");
const address = formData.get("address");
const image = formData.get("image");
if (!name || !username || !description || !email || !contactNumber || !address || !image) {
    return NextResponse.json({ error: "missing store information" }, { status: 400 });}
    // check if the user already has a store
    const store = await prisma.store.findFirst({

    where: { userId:userId }
    });

    //;
    }