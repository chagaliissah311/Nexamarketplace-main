/** @type {import('next').NextConfig} */
const nextConfig = {
    images:{
        unoptimized: true
    },
    middlewareClientMaxBodySize: '15mb'
};

export default nextConfig;
