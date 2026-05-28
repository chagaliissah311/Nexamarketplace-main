

const authSeller = async (userId) =>  {
    try {

        const store = await prisma.store.findUnique({
            where: {userId: userId},
            include: {store: true},
        })
        if(user.store){
            if(user.store.status === "approved"){
                return user.store.id
            }
        }else {
            return false
        }
    }catch (error) {

        console.error(error);
        return false
    }

}