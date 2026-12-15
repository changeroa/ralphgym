func heartRate(_ bytes:[UInt8])->Int? {
 guard bytes.count>=2 else{return nil}
 let flags=bytes[0]
 if flags & 6 == 4 {return nil}
 let wide=flags & 1 != 0
 guard !wide || bytes.count>=3 else{return nil}
 let bpm=Int(bytes[1])+(wide ? Int(bytes[2])<<8 : 0)
 return (1...255).contains(bpm) ? bpm : nil
}
