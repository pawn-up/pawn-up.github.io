#include <bits/stdc++.h>
using namespace std; mt19937 R;
int N; typedef vector<int> V;
bool touch(int r,int c,int s,int d){return r==s||c==d||(abs(r-s)<2&&abs(c-d)<2);}
void solve(const V&g,int r,V&q,int uc,int ur,vector<V>&o){ if(o.size()>1)return; if(r==N){o.push_back(q);return;}
 for(int c=0;c<N;c++){int z=g[r*N+c]; if(uc>>c&1||ur>>z&1||(r&&abs(q[r-1]-c)<2))continue; q[r]=c; solve(g,r+1,q,uc|1<<c,ur|1<<z,o);}}
bool conn(const V&g,int z){int s=-1,n=0;for(int i=0;i<N*N;i++)if(g[i]==z){s=i;n++;} if(s<0)return false; V st{s};set<int>v{s};while(st.size()){int i=st.back();st.pop_back();int r=i/N,c=i%N;for(auto[a,b]:{pair{0,1},{1,0},{0,-1},{-1,0}}){int x=r+a,y=c+b;if(x<0||y<0||x>=N||y>=N)continue;int j=x*N+y;if(g[j]==z&&v.insert(j).second)st.push_back(j);}}return (int)v.size()==n;}
// logic solver -> hardest rule used, 0 = fail
int logic(const V&g){ vector<char> p(N*N,1); V done(N*N,0); int lvl=1,placed=0;
 auto unit=[&](int k,int i){V u;for(int j=0;j<N*N;j++)if((k==0?j/N:k==1?j%N:g[j])==i)u.push_back(j);return u;};
 auto bad=[&](int a,int b){return a!=b&&(touch(a/N,a%N,b/N,b%N)||g[a]==g[b]);};
 while(placed<N){ bool ch=false;
  for(int k=0;k<3;k++)for(int i=0;i<N;i++){V u;for(int j:unit(k,i))if(p[j])u.push_back(j); if(u.empty())return 0; if(u.size()==1&&!done[u[0]]){done[u[0]]=1;placed++;ch=true;for(int j=0;j<N*N;j++)if(bad(u[0],j))p[j]=0;}}
  if(ch)continue;
  for(int j=0;j<N*N;j++)if(p[j]&&!done[j]){ // cells that would empty a unit
   for(int k=0;k<3&&p[j];k++)for(int i=0;i<N;i++){bool any=false;for(int x:unit(k,i))if(p[x]&&(x==j||!bad(j,x))){any=true;break;} if(!any){p[j]=0;ch=true;break;}}}
  if(ch){lvl=max(lvl,2);continue;}
  for(int n=2;n<=3&&!ch;n++)for(int k=0;k<2&&!ch;k++)for(int dir=0;dir<2&&!ch;dir++)for(int m=0;m<1<<N&&!ch;m++)if(__builtin_popcount(m)==n){
    int cov=0;for(int j=0;j<N*N;j++)if(p[j]){int L=k?j%N:j/N,z=g[j]; if(dir==0&&m>>z&1)cov|=1<<L; if(dir==1&&m>>L&1)cov|=1<<z;}
    if(__builtin_popcount(cov)==n)for(int j=0;j<N*N;j++)if(p[j]){int L=k?j%N:j/N,z=g[j];int A=dir?L:z,B=dir?z:L; if(!(m>>A&1)&&(cov>>B&1)){p[j]=0;ch=true;lvl=max(lvl,n+1);}}}
  if(!ch)return 0;}
 return lvl;}
int main(int c,char**a){R.seed(7);for(N=6;N<=9;N++){int want=30,cnt=0;map<int,int>have;map<int,int>quota{{1,2},{2,14},{3,10},{4,4}};set<V>seen;long tries=0;
 while(cnt<want){tries++;V q(N);iota(q.begin(),q.end(),0);bool ok;do{shuffle(q.begin(),q.end(),R);ok=true;for(int i=1;i<N;i++)if(abs(q[i]-q[i-1])<2)ok=false;}while(!ok);
  V g(N*N,-1);V z(N);iota(z.begin(),z.end(),0);shuffle(z.begin(),z.end(),R);vector<double>w(N);for(auto&x:w)x=0.15+(R()%1000)/500.0*(R()%3?0.5:1.5);
  for(int i=0;i<N;i++)g[i*N+q[i]]=z[i]; int left=N*N-N; while(left){int i=R()%(N*N);if(g[i]<0)continue;if((R()%1000)/1000.0>w[g[i]])continue;int d=R()%4,r=i/N+(d==0)-(d==1),e=i%N+(d==2)-(d==3);if(r<0||e<0||r>=N||e>=N||g[r*N+e]>=0)continue;g[r*N+e]=g[i];left--;}
  bool uni=false;for(int it=0;it<200;it++){vector<V>o;V t(N);solve(g,0,t,0,0,o);if(o.size()<2){uni=true;break;}
   V alt=o[0]==q?o[1]:o[0];V rs;for(int i=0;i<N;i++)if(alt[i]!=q[i])rs.push_back(i);shuffle(rs.begin(),rs.end(),R);bool did=false;
   for(int r:rs){int j=r*N+alt[r],old=g[j];V nb;for(auto[x,y]:{pair{0,1},{1,0},{0,-1},{-1,0}}){int s=r+x,e=alt[r]+y;if(s>=0&&e>=0&&s<N&&e<N&&g[s*N+e]!=old)nb.push_back(g[s*N+e]);}
    shuffle(nb.begin(),nb.end(),R);for(int n:nb){g[j]=n;if(conn(g,old)&&conn(g,n)){did=true;break;}g[j]=old;}if(did)break;}
   if(!did)break;}
  if(!uni)continue;int l=logic(g);if(!l)continue; V sz(N,0);for(int x:g)sz[x]++; int ones=count(sz.begin(),sz.end(),1); if(ones>1||*max_element(sz.begin(),sz.end())>2*N)continue; if(have[l]>=quota[l]||!seen.insert(g).second)continue;have[l]++;
  // relabel in reading order
  map<int,int>m;string s,sol;for(int x:g){if(!m.count(x)){int k=m.size();m[x]=k;}s+=char('a'+m[x]);}for(int x:q)sol+=char('0'+x);
  printf("%d %d %d %s %s\n",N,l,ones,s.c_str(),sol.c_str());fflush(stdout);cnt++;}
 fprintf(stderr,"N%d tries %ld\n",N,tries);}}
