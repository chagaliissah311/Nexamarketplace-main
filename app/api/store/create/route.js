import prisma from "@/lib/prisma";
import { getAuth } from "@clerk/nextjs/server";
import imagekit from "@/configs/imageKit";
import { NextResponse } from "next/server";


export async function POST(request) {
    try{
        const { userId } = getAuth(request);
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
        
        // Check if user exists in our database, if not create them (similar to webhook)
        let user = await prisma.user.findUnique({
            where: { id: userId }
        });
        
        if (!user) {
            // User doesn't exist in our database, we need to get their info from Clerk
            // For now, we'll create a basic user record - in a real app, you might want to fetch from Clerk API
            // or rely on the webhook to have created it already
            // But to prevent the error, we'll create a minimal user record
            user = await prisma.user.create({
                data: {
                    id: userId,
                    email: "", // Will be updated when webhook fires or user updates profile
                    name: "Clerk User", // Placeholder
                    image: "", // Empty string instead of null to satisfy NOT NULL constraint
                    role: "BUYER"
                }
            });
        }
        
        //Get the data from the form
        const formData = await request.formData();
        const name = formData.get("name");
        const description = formData.get("description");
        const imageUrl = formData.get("imageUrl");
        const address = formData.get("address");
        const contact = formData.get("contact");
        const username = formData.get("username");
        const image = formData.get("image");
        
        if (!name || !description || !imageUrl || !address || !contact || !username || !image) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        //check if the user has already registered a store
        const store = await prisma.store.findFirst({
            where: {userId: userId}
        })

        //if the user has already registered then send- status of store
        if (store){
            return NextResponse.json({status: store.status})
        }

        //check if username is already taken
        const isUsernameTaken = await prisma.store.findFirst({
            where:{username: username.toLowerCase()}
        })

        if (isUsernameTaken){
            return NextResponse.json({error: "Username is already taken"},{status : 400})
        
        }
        
        //image upload to imagekit
        const buffer = Buffer.from(await image.arrayBuffer());
        const response = await imagekit.upload({
            file: buffer,
            fileName: image.name,
            folder: "logos"
        })

        const optimisedImage = imagekit.url({
            path: response.filePath,
            transformation: [
                {quality: "auto"},
                {format: "webp"},
                {width: "512"},

            ] 
        })

         const newStore = await prisma.store.create({
             data: {
                 userId,
                 name,
                 description,
                 username: username.toLowerCase(),
                 email: imageUrl,
                 contact,
                 address,
                 logo: optimisedImage,
             }
         })
        
         return NextResponse.json({message: "application submitted successfully, waiting for approval"}, {status: 201})

          } catch (error) {
              console.error("Error creating store:", error);
              return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
          }
}

export async function GET(request) {
    try {
        const { userId } = getAuth(request)

        if (!userId) {
            return NextResponse.json({ status: "not registered" }, { status: 200 });
        }

        //check if the user has already registered a store
        const store = await prisma.store.findFirst({
            where: {userId: userId}
        })

        //if the user has already registered then send- status of store
        if (store){
            return NextResponse.json({status: store.status})
        }

        let user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            user = await prisma.user.create({
                data: {
                    id: userId,
                    email: "",
                    name: "Clerk User",
                    image: "",
                    role: "BUYER"
                }
            });
        }

        return NextResponse.json({
            status: "not registered"
        })


    } catch (error) {
        console.error(error);
        return NextResponse.json({ status: "not registered" }, { status: 200 });
    }
    
}