import Link from 'next/link';

export default function Home() {
    return (
        <div className="min-h-screen bg-brand-50 flex flex-col justify-center items-center p-4">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden">
                <div className="bg-brand-600 p-8 text-center">
                    <h1 className="text-3xl font-bold text-white mb-2">SatuChat</h1>
                    <p className="text-brand-100">Omnichannel Inbox for Enterprise</p>
                </div>

                <div className="p-8 space-y-6">
                    <p className="text-gray-600 text-center">
                        Connect your WhatsApp and Instagram accounts to manage all customer conversations securely.
                    </p>

                    <div className="space-y-4">
                        <Link
                            href="/login"
                            className="block w-full py-3 px-4 bg-brand-600 hover:bg-brand-700 text-white text-center font-medium rounded-lg transition-colors"
                        >
                            Sign In to Workspace
                        </Link>
                        <Link
                            href="/register"
                            className="block w-full py-3 px-4 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-center font-medium rounded-lg transition-colors"
                        >
                            Create New Workspace
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
