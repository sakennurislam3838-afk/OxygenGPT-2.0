#!/usr/bin/env python3
"""Train Bloom Core 100M from random initialization using the shared character vocabulary."""
import argparse, json, random
from pathlib import Path
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader

ROOT=Path(__file__).resolve().parent
VOCAB_PATH=ROOT.parent/"bloom-core-api"/"vocab.json"

class Corpus(Dataset):
    def __init__(self, files, stoi, block):
        text="\n".join(p.read_text(encoding="utf-8",errors="replace") for p in files)
        ids=[stoi.get(ch,1) for ch in text]
        self.data=torch.tensor(ids,dtype=torch.long); self.block=block
    def __len__(self): return max(0,len(self.data)-self.block-1)
    def __getitem__(self,i):
        return self.data[i:i+self.block],self.data[i+1:i+self.block+1]

class Attention(nn.Module):
    def __init__(self,d_model,n_heads,block):
        super().__init__(); self.n_heads=n_heads; self.head_dim=d_model//n_heads
        self.qkv=nn.Linear(d_model,3*d_model,bias=False); self.proj=nn.Linear(d_model,d_model,bias=False)
        self.register_buffer("mask",torch.tril(torch.ones(block,block)).view(1,1,block,block),persistent=False)
    def forward(self,x):
        b,t,c=x.shape
        q,k,v=self.qkv(x).chunk(3,dim=-1)
        split=lambda z:z.view(b,t,self.n_heads,self.head_dim).transpose(1,2)
        q,k,v=map(split,(q,k,v))
        scores=(q@k.transpose(-2,-1))*(self.head_dim**-0.5)
        scores=scores.masked_fill(self.mask[:,:,:t,:t]==0,float("-inf"))
        y=scores.softmax(dim=-1)@v
        return self.proj(y.transpose(1,2).contiguous().view(b,t,c))

class Layer(nn.Module):
    def __init__(self,d_model,n_heads,d_ff,block):
        super().__init__(); self.ln1=nn.LayerNorm(d_model); self.attn=Attention(d_model,n_heads,block)
        self.ln2=nn.LayerNorm(d_model)
        self.ff=nn.Sequential(nn.Linear(d_model,d_ff),nn.GELU(),nn.Linear(d_ff,d_model))
    def forward(self,x):
        x=x+self.attn(self.ln1(x)); return x+self.ff(self.ln2(x))

class BloomCore100M(nn.Module):
    def __init__(self,vocab_size,block=256,d_model=640,layers=20,heads=10,d_ff=2608):
        super().__init__(); self.block=block
        self.token=nn.Embedding(vocab_size,d_model); self.position=nn.Embedding(block,d_model)
        self.layers=nn.ModuleList([Layer(d_model,heads,d_ff,block) for _ in range(layers)])
        self.norm=nn.LayerNorm(d_model); self.output=nn.Linear(d_model,vocab_size,bias=False)
        self.output.weight=self.token.weight
    def forward(self,idx,targets=None):
        b,t=idx.shape
        x=self.token(idx)+self.position(torch.arange(t,device=idx.device))
        for layer in self.layers: x=layer(x)
        logits=self.output(self.norm(x))
        loss=None if targets is None else nn.functional.cross_entropy(logits.reshape(-1,logits.size(-1)),targets.reshape(-1))
        return logits,loss

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--data",default="data"); ap.add_argument("--out",default="checkpoints")
    ap.add_argument("--steps",type=int,default=1000); ap.add_argument("--batch-size",type=int,default=8)
    ap.add_argument("--block-size",type=int,default=256); ap.add_argument("--lr",type=float,default=3e-4)
    ap.add_argument("--resume",default="")
    a=ap.parse_args()
    torch.manual_seed(42); random.seed(42)
    meta=json.loads(VOCAB_PATH.read_text(encoding="utf-8")); stoi={s:i for i,s in enumerate(meta["tokens"])}
    files=sorted(Path(a.data).glob("**/*.txt"))
    if not files: raise SystemExit("No .txt corpus files. Add licensed UTF-8 text files to --data.")
    ds=Corpus(files,stoi,a.block_size)
    if len(ds)<a.batch_size: raise SystemExit("Corpus too small; add more text or reduce block/batch size.")
    device="cuda" if torch.cuda.is_available() else "cpu"
    model=BloomCore100M(meta["vocab_size"],block=a.block_size).to(device)
    params=sum(p.numel() for p in model.parameters())
    print(f"parameters={params:,} vocab={meta['vocab_size']} device={device}",flush=True)
    opt=torch.optim.AdamW(model.parameters(),lr=a.lr)
    step=0
    if a.resume:
        ck=torch.load(a.resume,map_location=device); model.load_state_dict(ck["model"])
        opt.load_state_dict(ck["optimizer"]); step=ck["step"]
    loader=DataLoader(ds,batch_size=a.batch_size,shuffle=True,drop_last=True); it=iter(loader)
    out=Path(a.out); out.mkdir(parents=True,exist_ok=True); model.train()
    while step<a.steps:
        try: x,y=next(it)
        except StopIteration: it=iter(loader); x,y=next(it)
        x,y=x.to(device),y.to(device)
        _,loss=model(x,y); opt.zero_grad(set_to_none=True); loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.0); opt.step(); step+=1
        if step==1 or step%25==0: print(f"step={step} loss={loss.item():.4f}",flush=True)
        if step%250==0 or step==a.steps:
            path=out/f"bloom-core-step-{step}.pt"
            torch.save({"step":step,"model":model.state_dict(),"optimizer":opt.state_dict(),
                "config":{"vocab_size":meta["vocab_size"],"block":a.block_size,"d_model":640,
                          "layers":20,"heads":10,"d_ff":2608,"parameters":params},
                "tokenizer_version":meta["version"]},path)
            print(f"checkpoint={path}",flush=True)
    print("Run finished. Evaluate on held-out data before deploying weights.",flush=True)

if __name__=="__main__": main()
