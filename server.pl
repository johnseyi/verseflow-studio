#!/usr/bin/perl
# VerseFlow 2 local server. Core Perl only, loopback only. Audio is never written to disk.
use strict;
use warnings;
use IO::Socket::INET;
use IO::Select;
use JSON::PP;
use FindBin;
use Getopt::Long;
use Digest::SHA qw(sha256_hex);
use POSIX qw(WNOHANG);
use Time::HiRes qw(time sleep);

my ($port,$open,$service,$no_verifier,$model)=(8732,0,0,0,'');
GetOptions('port=i'=>\$port,'open'=>\$open,'service'=>\$service,'no-verifier'=>\$no_verifier,'model=s'=>\$model)
  or die "Usage: server.pl [--port 8732] [--open] [--no-verifier] [--model file] [--service]\n";
die "Port 8731 is the live service. Add --service only when promoting this version.\n" if $port==8731 && !$service;
die "Choose a port from 1024 to 65535.\n" if $port<1024 || $port>65535;
my $root=$FindBin::Bin;
chdir "$root/web" or die "Missing web directory. Keep the whole folder together.\n";
my $data_dir=$ENV{VERSEFLOW_DATA} || "$root/data";
my $url="http://127.0.0.1:$port";
my $instance=$service?'service':'rehearsal';
my $server=IO::Socket::INET->new(LocalAddr=>'127.0.0.1',LocalPort=>$port,Proto=>'tcp',Listen=>64,ReuseAddr=>1)
  or die "Cannot start on $url. Another program is using port $port. $!\n";
$|=1;
$SIG{PIPE}='IGNORE';
print "VerseFlow 2 ($instance)\nStudio              $url/\nOBS Browser Source  $url/output?role=obs\n";

my $json=JSON::PP->new->utf8->canonical;
my $boot=sprintf('%x%x',int(time*1000),$$);
my ($seq,$rev,$epoch,$slide,$previous,$sent_at,$reason,$key,$controller,$last_send)=(0,0,0,undef,undef,0,'',0,undef,'');
my (%viewers,%input,%when,%need,%parked,%up);
my $select=IO::Select->new($server);
my %types=(html=>'text/html; charset=utf-8',js=>'text/javascript',css=>'text/css',svg=>'image/svg+xml',jpg=>'image/jpeg',json=>'application/json',gz=>'application/gzip',woff2=>'font/woff2',mjs=>'text/javascript',wasm=>'application/wasm',onnx=>'application/octet-stream',bin=>'application/octet-stream');
my %limit=('/verify'=>700_000,'/verify-luganda'=>700_000,'/background'=>3_000_000);
my $true=JSON::PP::true; my $false=JSON::PP::false;

# ---- Optional verifier (whisper.cpp). A small watcher process owns it, so it can never outlive this server.
my %v=(status=>'off',model=>'',port=>0,pid=>0,pipe=>undef,tries=>0,next=>0,probe=>0);
{
 my $bin="$root/runtime/whisper-server";
 ($model)=grep {-f} ("$root/runtime/ggml-base.en.bin","$root/runtime/ggml-small.en.bin") unless $model;
 if(!$no_verifier && -x $bin && $model && -f $model){
  ($v{model})=$model=~m{ggml-(.+)\.bin$}; $v{model}//='custom'; $v{bin}=$bin; $v{file}=$model; $v{status}='starting';
 }
}
# Luganda has its own, larger recognizer. It runs only while the operator has switched it on.
# Sunbird's model stores Luganda under the unused language code "ba".
my $lug_file="$root/runtime/ggml-large-v3-sunbird-q5_0.bin";
my %lug=(status=>(-f $lug_file && -x "$root/runtime/whisper-server")?'off':'missing',model=>'sunbird',lang=>'ba',port=>0,pid=>0,pipe=>undef,tries=>0,next=>0,probe=>0,bin=>"$root/runtime/whisper-server",file=>$lug_file);
sub stop_engine { my $e=shift; close $e->{pipe} if $e->{pipe}; if($e->{pid}){for(1..15){last if waitpid($e->{pid},WNOHANG)==$e->{pid};sleep .1}} $e->{pid}=0; $e->{pipe}=undef }
sub start_verifier {
 my $e=shift;
 my $probe=IO::Socket::INET->new(LocalAddr=>'127.0.0.1',LocalPort=>0,Listen=>1) or return;
 $e->{port}=$probe->sockport; close $probe;
 pipe(my $r,my $w) or return;
 my $pid=fork(); return unless defined $pid;
 if(!$pid){
  close $w; close $_ for $select->handles; close $_ for grep {defined} $v{pipe},$lug{pipe};
  $SIG{INT}='IGNORE'; $SIG{TERM}='DEFAULT'; $SIG{HUP}='IGNORE';
  my $child=fork();
  if(!$child){
   open STDIN,'<','/dev/null'; open STDOUT,'>','/dev/null'; open STDERR,'>','/dev/null';
   # Large models always work through 30 s unless told otherwise. 768 is about 15 s, more than is ever sent.
   exec $e->{bin},'-m',$e->{file},'--host','127.0.0.1','--port',$e->{port},'-t',4,'-nt','-sns','-nf','-l',$e->{lang}||'en',($e->{file}=~/large/?('-ac',768):()) or POSIX::_exit(1);
  }
  my $s=IO::Select->new($r);
  while(1){ last if $s->can_read(.4); if(waitpid($child,WNOHANG)==$child){POSIX::_exit(1)} }
  kill 'TERM',$child; for(1..10){POSIX::_exit(0) if waitpid($child,WNOHANG)==$child; sleep .1} kill 'KILL',$child; POSIX::_exit(0);
 }
 close $r; $e->{pid}=$pid; $e->{pipe}=$w; $e->{status}='starting'; $e->{began}=time;
}
sub tend_verifier {
 my $e=shift;
 return if $e->{status} =~ /^(off|missing)$/;
 if($e->{pid} && waitpid($e->{pid},WNOHANG)==$e->{pid}){
  close $e->{pipe} if $e->{pipe}; $e->{pid}=0; $e->{pipe}=undef; $e->{status}='failed'; $e->{tries}++; $e->{next}=time+2*$e->{tries};
 }
 if(!$e->{pid}){ start_verifier($e) if $e->{tries}<4 && time>=$e->{next}; return }
 if($e->{status} eq 'starting' && time-$e->{probe}>.4){
  $e->{probe}=time;
  if(my $s=IO::Socket::INET->new(PeerAddr=>'127.0.0.1',PeerPort=>$e->{port},Timeout=>.3)){
   # The port opens before the model has loaded, so ask for a real answer.
   print $s "GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
   my $got=''; sysread($s,$got,200) if IO::Select->new($s)->can_read(.12);
   close $s; $e->{status}='ready' if $got=~m{^HTTP/1\.1 200};
  }
 }
}
sub finish { stop_engine($_) for \%v,\%lug; exit 0 }
$SIG{$_}=\&finish for qw(INT TERM HUP);

sub respond {
 my ($socket,$code,$type,$body,$cache)=@_;
 my $msg="HTTP/1.1 $code\r\nContent-Type: $type\r\nContent-Length: ".length($body)."\r\nConnection: close\r\nCache-Control: ".($cache?'max-age=86400, immutable':'no-store')."\r\n"
  ."X-Content-Type-Options: nosniff\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\n"
  # connect-src 'self' means these pages cannot contact the internet, even by mistake.
  ."Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'\r\n\r\n";
 print $socket $msg,$body;
}
sub reply { my ($s,$data,$code)=@_; respond($s,$code||'200 OK','application/json',$json->encode($data)) }
sub tag {"$boot.$seq"}
sub state_now {return {tag=>tag(),boot=>$boot,rev=>$rev,slide=>$slide,key=>$key?$true:$false}}
sub status {
 my $now=time;
 delete $viewers{$_} for grep {$now-$viewers{$_}{at}>5} keys %viewers;
 return {%{state_now()},epoch=>$epoch,previous=>$previous,sentAt=>$sent_at,reason=>$reason,instance=>$instance,port=>$port,
  controller=>$controller?{id=>$controller->{id},age=>$now-$controller->{at}}:undef,
  viewers=>[map {my $x=$viewers{$_};+{id=>$_,role=>$x->{role},rev=>$x->{rev},visible=>$x->{visible},obs=>$x->{obs},current=>($x->{rev}==$rev && $x->{boot} eq $boot)?$true:$false,renderedAt=>$x->{renderedAt},age=>$now-$x->{at}}} sort keys %viewers],
  verifier=>{status=>$v{status},model=>$v{model}},luganda=>$lug{status}};
}
sub changed { $seq++; for my $s (values %parked){ my $c=$s->{socket}; reply($c,state_now()); drop_client($c) } }
# What was shown and when, one file per day, on this Mac only. A full disk must never stop a verse.
sub record {
 my @t=localtime; my $day=sprintf '%04d-%02d-%02d',$t[5]+1900,$t[4]+1,$t[3];
 mkdir $data_dir unless -d $data_dir; mkdir "$data_dir/record" unless -d "$data_dir/record";
 if(open my $f,'>>:raw',"$data_dir/record/$day.jsonl"){ print $f $json->encode({at=>$sent_at,ref=>$slide->{ref},version=>$slide->{version},how=>$reason=~/^auto/?'auto':'you'}),"\n"; close $f }
}
sub text_ok { my ($x,$max)=@_; return defined $x && !ref $x && length($x)<=$max }
sub clean_slide {
 my $x=shift; return unless ref $x eq 'HASH' && text_ok($x->{text},2400) && length $x->{text} && text_ok($x->{ref},90) && length $x->{ref} && text_ok($x->{version},12);
 my %o; if(defined $x->{text2}){ return unless text_ok($x->{text2},2400) && text_ok($x->{version2},12); @o{qw(text2 version2)}=@$x{qw(text2 version2)} }
 %o=(%o,text=>$x->{text},ref=>$x->{ref},version=>$x->{version});
 for my $k (qw(key theme layout font align size bg)){ $o{$k}=$x->{$k} if text_ok($x->{$k},90) }
 for my $k (qw(overlay margin px page pages)){ $o{$k}=0+$x->{$k} if defined $x->{$k} && !ref $x->{$k} && $x->{$k}=~/^\d{1,4}(\.\d+)?$/ }
 delete $o{bg} if $o{bg} && $o{bg}!~/^[a-f0-9]{16}$/;
 return \%o;
}
sub owns { my $d=shift; return $controller && text_ok($d->{controller},80) && $controller->{id} eq $d->{controller} }
sub post {
 my ($s,$path,$headers,$body)=@_;
 if($path eq '/verify' || $path eq '/verify-luganda'){
  my $e=$path eq '/verify'?\%v:\%lug;
  return reply($s,{error=>'unavailable'},'503 Service Unavailable') unless $e->{status} eq 'ready';
  return reply($s,{error=>'busy'},'429 Too Many Requests') if grep {$_->{engine}==$e} values %up;
  return reply($s,{error=>'length'},'400 Bad Request') if length($body)<16000 || length($body)%2;
  my $wav='RIFF'.pack('V',36+length $body).'WAVEfmt '.pack('VvvVVvv',16,1,1,16000,32000,2,16).'data'.pack('V',length $body).$body;
  my $b="vf$boot"; my $form='';
  $form.="--$b\r\nContent-Disposition: form-data; name=\"$_->[0]\"\r\n\r\n$_->[1]\r\n" for (['response_format','json'],['temperature','0.0'],['temperature_inc','0.0']);
  $form.="--$b\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.wav\"\r\nContent-Type: audio/wav\r\n\r\n$wav\r\n--$b--\r\n";
  my $u=IO::Socket::INET->new(PeerAddr=>'127.0.0.1',PeerPort=>$e->{port},Timeout=>.5) or return reply($s,{error=>'unavailable'},'503 Service Unavailable');
  binmode $u; print $u "POST /inference HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=$b\r\nContent-Length: ".length($form)."\r\n\r\n",$form;
  $up{$u}={engine=>$e,socket=>$u,client=>$s,buf=>'',at=>time}; $select->add($u); $when{$s}=time;
  return 'later';
 }
 if($path eq '/background'){
  my ($id)=$headers=~/^X-Controller: ([\w-]{1,80})\r?$/mi;
  return reply($s,{error=>'controller'},'409 Conflict') unless owns({controller=>$id});
  return reply($s,{error=>'Use a JPEG image under 3 MB.'},'400 Bad Request') unless $body=~/^\xff\xd8\xff/ && $body=~/\xff\xd9\s*$/;
  my $hash=substr(sha256_hex($body),0,16);
  mkdir $data_dir unless -d $data_dir;
  open my $f,'>:raw',"$data_dir/bg-$hash.jpg" or return reply($s,{error=>'Could not save the image.'},'500 Error');
  print $f $body; close $f;
  return reply($s,{ok=>$true,bg=>$hash});
 }
 my $d=eval {$json->decode($body)};
 return reply($s,{error=>'json'},'400 Bad Request') unless ref $d eq 'HASH';
 if($path eq '/output'){
  return reply($s,{error=>'id'},'400 Bad Request') unless text_ok($d->{id},80) && $d->{id}=~/^[\w-]+$/;
  if($d->{gone}){delete $viewers{$d->{id}}}
  elsif(keys %viewers<20 || $viewers{$d->{id}}){
   my $role=($d->{role}//'')=~/^(obs|test)$/?$1:'local';
   $viewers{$d->{id}}={at=>time,role=>$role,rev=>($d->{rev}//'')=~/^(\d{1,9})$/?0+$1:-1,boot=>text_ok($d->{boot},40)?$d->{boot}:'',visible=>$d->{visible}?$true:$false,obs=>$d->{obs}?$true:$false,renderedAt=>($d->{renderedAt}//'')=~/^(\d{1,16})$/?0+$1:0};
  }
  return reply($s,{ok=>$true});
 }
 if($path eq '/studio'){
  return reply($s,{error=>'id'},'400 Bad Request') unless text_ok($d->{controller},80) && $d->{controller}=~/^[\w-]+$/;
  if($d->{release}){$controller=undef if owns($d)}
  elsif($d->{takeover} || !$controller || ($d->{claim} && time-$controller->{at}>8)){$controller={id=>$d->{controller},at=>time}}
  elsif(owns($d)){$controller->{at}=time}
  return reply($s,status());
 }
 if($path eq '/clear'){ # Any studio may blank the screen. The new epoch rejects every send prepared earlier.
  $epoch++; if($slide){$previous=$slide;$slide=undef;$rev++;$sent_at=int(time*1000)} $reason='clear'; changed();
  return reply($s,status());
 }
 if($path eq '/send'){
  return reply($s,{%{status()},error=>'controller'},'409 Conflict') unless owns($d);
  return reply($s,{%{status()},error=>'stale'},'409 Conflict') unless defined $d->{epoch} && $d->{epoch}=~/^\d+$/ && $d->{epoch}==$epoch;
  my $next=clean_slide($d->{slide}) or return reply($s,{error=>'slide'},'400 Bad Request');
  my $same=$slide && $json->encode($slide) eq $json->encode($next);
  my $repeat=text_ok($d->{id},80) && length $d->{id} && $d->{id} eq $last_send;
  if(!$same && !$repeat){
   $previous=$slide if $slide; $slide=$next; $rev++; $sent_at=int(time*1000);
   $reason=text_ok($d->{reason},40)?$d->{reason}:''; $last_send=text_ok($d->{id},80)?$d->{id}:''; record(); changed();
  }
  return reply($s,{%{status()},ok=>$true,unchanged=>($same||$repeat)?$true:$false});
 }
 if($path eq '/luganda'){ # Needs about 1.3 GB of memory, so it is started and stopped by hand.
  return reply($s,{%{status()},error=>'controller'},'409 Conflict') unless owns($d);
  if($d->{on}){ if($lug{status}=~/^(off|failed)$/){$lug{tries}=0;$lug{next}=0;$lug{status}='starting'} }
  elsif($lug{status} ne 'missing'){ stop_engine(\%lug); $lug{status}='off' }
  return reply($s,status());
 }
 if($path eq '/config'){
  return reply($s,{%{status()},error=>'controller'},'409 Conflict') unless owns($d);
  $key=$d->{key}?1:0; changed(); return reply($s,status());
 }
 respond($s,'404 Not Found','text/plain','Not found');
}
sub allowed {
 my ($headers)=@_;
 my ($verb,$path,$query)=$headers=~m{\A(GET|POST) (/[^ ?]*)(?:\?([^ ]*))? HTTP/1\.[01]\r?$}m;
 return unless $path && $headers=~/^Host: (?:127\.0\.0\.1|localhost):$port\r?$/mi;
 return if $headers=~/^Sec-Fetch-Site: cross-site/mi;
 if($verb eq 'POST'){
  return unless $headers=~m{^Origin: http://(?:localhost|127\.0\.0\.1):$port\r?$}mi;
  my $type=$path=~m{^/verify}?'audio/pcm':$path eq '/background'?'image/jpeg':'application/json';
  return unless $headers=~m{^Content-Type: \Q$type\E\r?$}mi;
 }
 return ($verb,$path,$query//'');
}
sub serve {
 my ($s,$verb,$path,$query,$headers,$body)=@_;
 return post($s,$path,$headers,$body) if $verb eq 'POST';
 if($path eq '/state'){ # Long poll. The answer leaves the moment something changes, with no page timers involved.
  if($query=~/^since=([\w.]+)$/ && $1 eq tag()){$parked{$s}={socket=>$s,at=>time};return 'later'}
  return reply($s,state_now());
 }
 return reply($s,status()) if $path eq '/monitor';
 return reply($s,{app=>'VerseFlow',version=>'2.0',instance=>$instance,port=>$port,verifier=>$v{status},model=>$v{model}}) if $path eq '/health';
 if($path eq '/record'){
  my @days; if(opendir my $h,"$data_dir/record"){ @days=sort map {/^(\d{4}-\d\d-\d\d)\.jsonl$/?$1:()} readdir $h; closedir $h } my ($day)=$query=~/^day=(\d{4}-\d\d-\d\d)$/; $day//=$days[-1]; my @rows;
  if(defined $day && open my $f,'<:raw',"$data_dir/record/$day.jsonl"){ while(<$f>){ my $r=eval {$json->decode($_)}; push @rows,$r if ref $r eq 'HASH' } }
  return reply($s,{days=>\@days,day=>$day,rows=>\@rows});
 }
 if($path=~m{^/bg-([a-f0-9]{16})\.jpg$}){
  if(open my $fh,'<:raw',"$data_dir/bg-$1.jpg"){local $/;return respond($s,'200 OK','image/jpeg',scalar <$fh>,1)}
 }
 $path='/index.html' if $path eq '/';
 $path='/output.html' if $path eq '/output';
 if($path=~m{^/([a-zA-Z0-9_-][a-zA-Z0-9._-]*\.([a-z0-9]+))$} && $types{$2}){
  my ($file,$type)=($1,$types{$2});
  if(open my $fh,'<:raw',$file){local $/;return respond($s,'200 OK',$type,scalar <$fh>)}
 }
 respond($s,'404 Not Found','text/plain','Not found');
}
sub drop_client {
 my $s=shift;
 $select->remove($s); delete $input{$s}; delete $when{$s}; delete $need{$s}; delete $parked{$s}; close $s;
}
sub end_upstream {
 my ($u,$ok)=@_; my $x=delete $up{$u}; $select->remove($u); close $u;
 my $c=$x->{client}; return unless exists $when{$c};
 my ($head,$body)=split /\r\n\r\n/,$x->{buf},2;
 my $d=$ok && ($head//'')=~m{^HTTP/1\.1 200} ? eval {$json->decode($body)} : undef;
 if(ref $d eq 'HASH' && defined $d->{text}){reply($c,{text=>$d->{text},ms=>int(1000*(time-$x->{at}))})}
 else{reply($c,{error=>'failed'},'502 Bad Gateway')}
 drop_client($c);
}
if($open && $^O eq 'darwin'){
 my @browser=-d '/Applications/Google Chrome.app'?('-a','Google Chrome'):();
 system('/usr/bin/open',@browser,"$url/");
}
while(1){
 tend_verifier($_) for \%v,\%lug;
 for my $s ($select->can_read(.25)){
  if($s==$server){
   my $c=$server->accept or next; binmode $c;
   $select->add($c); $when{$c}=time; $input{$c}=''; next;
  }
  if(my $x=$up{$s}){
   my $n=sysread($s,my $part,65536);
   if($n){$x->{buf}.=$part}else{end_upstream($s,1)}
   next;
  }
  next unless exists $when{$s};
  my $len=sysread($s,my $chunk,65536);
  if(!$len){drop_client($s);next}
  next if $parked{$s};
  $input{$s}.=$chunk;
  if(!$need{$s}){
   my $at=index($input{$s},"\r\n\r\n");
   if($at<0){drop_client($s) if length($input{$s})>32768;next}
   my $headers=substr($input{$s},0,$at);
   my ($verb,$path,$query)=allowed($headers);
   my ($size)=$headers=~/^Content-Length: (\d+)\r?$/mi; $size//=0;
   if(!$verb || $size>($limit{$path}||65536)){respond($s,'400 Bad Request','text/plain','Invalid request');drop_client($s);next}
   $need{$s}=[$verb,$path,$query,$headers,$at+4,$size];
  }
  my ($verb,$path,$query,$headers,$start,$size)=@{$need{$s}};
  next if length($input{$s})<$start+$size;
  my $r=eval {local $SIG{ALRM}=sub {die "timeout"};alarm 10;my $x=serve($s,$verb,$path,$query,$headers,substr($input{$s},$start,$size));alarm 0;$x};
  alarm 0;
  drop_client($s) unless ($r//'') eq 'later';
 }
 my $now=time;
 for my $x (values %parked){if($now-$x->{at}>2){my $s=$x->{socket};reply($s,state_now());drop_client($s)}}
 for my $x (values %up){end_upstream($x->{socket},0) if $now-$x->{at}>($x->{engine}==\%lug?11:6)}
 for my $s ($select->handles){next if $s==$server || $up{$s};drop_client($s) if exists $when{$s} && $now-$when{$s}>12}
}
