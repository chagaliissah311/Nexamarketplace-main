import {getAuth} from "@clerk/nextjs/server";


//add a new product
export async function POST(req) {
    try {

const {userId} = getAuth(req);


    } catch (error) {
    }
}