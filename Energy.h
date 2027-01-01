// Sample five windows. Band-limit the centre channel (or stereo mix)
// to speech frequencies and return only 50 ms log energy values.
if(argc==5){
 if(st->codecpar->codec_type!=AVMEDIA_TYPE_AUDIO||ctx->duration<30000000)return 9;
 GET(avcodec_find_decoder); GET(avcodec_alloc_context3); GET(avcodec_parameters_to_context);
 GET(avcodec_open2); GET(avcodec_send_packet); GET(avcodec_receive_frame); GET(av_frame_alloc);
 GET(av_seek_frame); GET(avcodec_flush_buffers); strcpy(strrchr(path,47)+1,"libswresample.7.dylib");lib=dlopen(path,RTLD_NOW|RTLD_LOCAL);if(!lib)return 12; GET(swr_alloc_set_opts2); GET(swr_init); GET(swr_convert); GET(swr_free);
 const AVCodec *c=p_avcodec_find_decoder(codec);
 AVCodecContext *d=p_avcodec_alloc_context3(c);
 if(!c||!d||p_avcodec_parameters_to_context(d,st->codecpar)<0||p_avcodec_open2(d,c,NULL)<0)return 10;
 AVFrame *fr=p_av_frame_alloc(); AVPacket *pkt=p_av_packet_alloc();
 FILE *out=fopen(argv[3],"wx");if(!out)return 7;
 double base=ctx->start_time==AV_NOPTS_VALUE?0:ctx->start_time/1e6;
 double duration=ctx->duration/1e6;
 int count=FFMIN(800,(int)(duration*4));
 for(int w=0;w<5;w++){
 int first=round((duration*20-count)*w/4);
 double start=first*.05;
 if(p_av_seek_frame(ctx,-1,(base+start)*1e6,AVSEEK_FLAG_BACKWARD)<0)continue;
 p_avcodec_flush_buffers(d);
 SwrContext *s=NULL;AVChannelLayout mono=AV_CHANNEL_LAYOUT_MONO;
 if(p_swr_alloc_set_opts2(&s,&mono,AV_SAMPLE_FMT_FLT,8000,&d->ch_layout,d->sample_fmt,d->sample_rate,0,NULL)<0||p_swr_init(s)<0)return 11;
 double e[800]={0},lp=0,hp=0;
 while(p_av_read_frame(ctx,pkt)>=0){
 int done=0;
 if(pkt->stream_index==n&&p_avcodec_send_packet(d,pkt)>=0){
 while(p_avcodec_receive_frame(d,fr)==0){
 if(fr->best_effort_timestamp==AV_NOPTS_VALUE)continue;
 double t=fr->best_effort_timestamp*av_q2d(st->time_base)-base-start;
 if(t>=count*.05){done=1;break;}
 float buf[32768];uint8_t *dst=(uint8_t*)buf;
 int len=p_swr_convert(s,&dst,32768,(const uint8_t**)fr->extended_data,fr->nb_samples);
 for(int j=0;j<len;j++){
 int k=(int)floor((t*8000+j)/400);
 lp+=.89*(buf[j]-lp);hp+=.16*(lp-hp);
 if(k>=0&&k<count)e[k]+=(lp-hp)*(lp-hp);
 }
 }
 }
 p_av_packet_unref(pkt);if(done)break;
 }
 p_swr_free(&s);
 fprintf(out,"%d",first);
 for(int i=0;i<count;i++)fprintf(out," %.1f",10*log10(1e-12+e[i]/400));
 fprintf(out,"\n");
 }
 return fclose(out);
}
