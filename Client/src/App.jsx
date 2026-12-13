import React from 'react'
import { Navigate, Route, Routes} from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import { useState } from 'react';
import { useEffect } from 'react';
import ProtectedRoute from './Components/ProtectRoute';
import Billing from './pages/Billing';
import Builder from './pages/Builder';
import Navbar from './Components/Navbar';
import axios from 'axios';
import {Toaster} from "react-hot-toast";

const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

export const ServerUrl = isLocal
  ? "http://localhost:8001"
  : "https://voxeraaiserver.onrender.com";

export const CLIENT_URL = isLocal
  ? "http://localhost:5174"
  : "https://voxeraai.onrender.com";

function App(){

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);


  useEffect(()=>{
    const fetchMe = async ()=>{
      try{
        const res = await axios.get(ServerUrl + "/api/user/current-user", {withCredentials:true})
        setUser(res.data);
        setLoading(false)
      } catch(error){
        console.log(error);
        setLoading(false);
      }
    }
    fetchMe();
  },[])
  return (
    <>
    <Toaster position='top-right'/>
      <Routes>
        <Route path="/login" element={<Login setUser={setUser} />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute user={user} loading={loading}>
              <Navbar setUser={setUser} user={user} />
              <Routes>
                <Route path="/" element={<Home user={user} />} />
                <Route
                  path="/builder"
                  element={<Builder user={user} setUser={setUser} />}
                />
                <Route path="/billing" element={<Billing user={user} setUser={setUser} />} />

                <Route path='*' element={<Navigate to="/" replace/>} />
              </Routes>


            </ProtectedRoute>
          }
        />
      </Routes>
    </>
  );
}

export default App;
