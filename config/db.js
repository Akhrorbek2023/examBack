import mongoose from "mongoose";

export const connectDb = async (mongoUri) => {
  const con = await mongoose.connect(mongoUri);

  console.log('Mongodb ishga tushdi')

  
};
