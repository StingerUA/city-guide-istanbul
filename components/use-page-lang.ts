'use client';
import {useEffect,useState} from 'react';
import {isLang,isRtl,type Lang} from '@/lib/model';

/**
 * Starts in the phone's language (sent by the server) unless the visitor chose another one before. The choice is
 * remembered, so sign-in and the guide continue in the same language.
 */
export function usePageLang(first:Lang):[Lang,(l:Lang)=>void]{
 const [lang,setLang]=useState(first);
 useEffect(()=>{try{const saved=localStorage.getItem('city-guide-language');if(isLang(saved))setLang(saved);else localStorage.setItem('city-guide-language',first)}catch{}},[first]);
 useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dir=isRtl(lang)?'rtl':'ltr'},[lang]);
 return [lang,l=>{setLang(l);try{localStorage.setItem('city-guide-language',l)}catch{}}];
}
