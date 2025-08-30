import mongoose from 'mongoose';

const connectDB = async () => {
    try {
        // MongoDB connection options
        const options = {
            serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
            socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
            maxPoolSize: 10, // Maintain up to 10 socket connections
        };

        // MongoDB URI
        let mongoURI = process.env.MONGODB_URI;

        // For development, use a simpler connection string if the main one fails
        if (!mongoURI) {
            mongoURI = 'mongodb://localhost:27017/assignment-tracker';
            console.log('⚠️ Using local MongoDB. Make sure MongoDB is running locally.');
        }

        const conn = await mongoose.connect(mongoURI, options);

        console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
        console.log(`📊 Database: ${conn.connection.name}`);

        // Connection event listeners
        mongoose.connection.on('connected', () => {
            console.log('✅ MongoDB connected successfully');
        });

        mongoose.connection.on('error', (err) => {
            console.error('❌ MongoDB connection error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.log('⚠️ MongoDB disconnected');
        });

        // Handle application termination
        process.on('SIGINT', async () => {
            await mongoose.connection.close();
            console.log('📤 MongoDB connection closed through app termination');
            process.exit(0);
        });

    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        
        // If MongoDB Atlas fails, try local MongoDB
        if (error.message.includes('ENOTFOUND') || error.message.includes('authentication failed')) {
            console.log('🔄 Attempting to connect to local MongoDB...');
            try {
                const localConn = await mongoose.connect('mongodb://localhost:27017/assignment-tracker');
                console.log(`✅ Local MongoDB Connected: ${localConn.connection.host}`);
                return;
            } catch (localError) {
                console.error('❌ Local MongoDB also failed:', localError.message);
                console.log('💡 Please install MongoDB locally or check your Atlas connection string');
            }
        }
        
        process.exit(1);
    }
};

export default connectDB;
